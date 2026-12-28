/**
 * Liderbot — virtual assistant for agents and supervisors.
 *
 * Channels:
 *  - WhatsApp Business (Meta Cloud API): GET/POST /api/liderbot/webhook. Answers only when Liderbot is enabled
 *    and inside a configured schedule; otherwise the message is recorded as "Derivado".
 *  - App: POST /api/liderbot/chat (authenticated user of the mobile app), 24/7.
 *  - Panel: POST /api/liderbot/probar (administrator testing from the SOC), 24/7.
 *
 * With ANTHROPIC_API_KEY set, replies come from Claude (see ai.ts) with tools mapped to the enabled capabilities
 * (generar código de traslado, cerrar sesión de turno, consultar, escalar). Without a key, or if the AI fails,
 * the rule-based answers below are used. Tools always act on the authenticated / phone-matched user only.
 * Every exchange is written to `attentionLog` / `liderbotChat` and the audit log.
 */
import type { FastifyInstance } from 'fastify';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { config } from './config.ts';
import { pool, tx, audit } from './db.ts';
import { getKey, mutateKey } from './state.ts';
import type { Json } from './state.ts';
import { publish } from './events.ts';
import { fecha, hora } from './projections.ts';
import { authenticate, requireAdmin } from './auth.ts';
import type { DbUser } from './users.ts';
import { aiEnabled, aiModel, runAssistant, AiUnavailable } from './ai.ts';
import type { AiTool, ChatTurn } from './ai.ts';

const DAY_IDX: Record<string, number> = { dom: 0, lun: 1, mar: 2, 'mié': 3, mie: 3, jue: 4, vie: 5, 'sáb': 6, sab: 6 };

/** Is `now` inside a schedule like { dias: 'Lun - Vie', inicio: '19:00', fin: '07:00' } (overnight aware)? */
export function inSchedule(s: Json, now: Date) {
  if (!s?.activo) return false;
  const local = new Date(now.toLocaleString('en-US', { timeZone: 'America/Guayaquil' }));
  const [a, b] = String(s.dias || '').toLowerCase().split('-').map((x: string) => DAY_IDX[x.trim().slice(0, 3)] ?? DAY_IDX[x.trim()]);
  const day = local.getDay();
  const dayOk = a == null ? true : b == null ? day === a : a <= b ? day >= a && day <= b : day >= a || day <= b;
  const mins = local.getHours() * 60 + local.getMinutes();
  const toMin = (t: string) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
  const ini = toMin(s.inicio), fin = toMin(s.fin);
  const timeOk = ini <= fin ? mins >= ini && mins <= fin : mins >= ini || mins <= fin;
  return dayOk && timeOk;
}

export async function sendWhatsApp(to: string, text: string) {
  const { token, phoneNumberId } = config.whatsapp;
  if (!token || !phoneNumberId || !to) return false;
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: to.replace(/\D/g, ''), type: 'text', text: { body: text } }),
    });
    return res.ok;
  } catch { return false; }
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export type Canal = 'whatsapp' | 'app' | 'panel';
type BotUser = Pick<DbUser, 'id' | 'nombres' | 'perfil' | 'username'>;

export interface BotResult {
  reply: string | null;
  motivo: string;
  estado: 'Cerrado' | 'No Atendido' | 'Derivado';
  escalado: boolean;
  ia: boolean;
}

// ---------------------------------------------------------------- actions (shared by AI tools and rules)

async function liderbotConfig(): Promise<Json> { return (await getKey('liderbot'))?.value || {}; }

async function findUserByPhone(from: string): Promise<BotUser | undefined> {
  const digits = from.replace(/\D/g, '');
  if (digits.length < 7) return undefined;
  const { rows } = await pool.query(`SELECT id, nombres, perfil, username FROM usuarios WHERE activo AND regexp_replace(coalesce(telefono,''), '\\D', '', 'g') LIKE '%' || right($1, 9)`, [digits]);
  return rows[0];
}

/** Create a 20-minute transfer code for the named destination unit. */
async function generarCodigo(destino: string, user: BotUser): Promise<{ ok: boolean; text: string }> {
  const clientes: Json[] = (await getKey('clientes'))?.value || [];
  const all = clientes.flatMap(c => (c.unidades || []).map((u: Json) => ({ c, u })));
  const q = norm(destino || '');
  const matches = q ? all.filter(({ u }) => norm(String(u.nominativo)).includes(q) || q.includes(norm(String(u.nominativo)))) : [];
  if (matches.length !== 1) {
    const opciones = (matches.length ? matches : all).slice(0, 8).map(({ u, c }) => `${u.nominativo} (${c.nombre})`).join('; ');
    return { ok: false, text: matches.length ? `Hay varias unidades que coinciden: ${opciones}. Pide el nombre exacto.` : `No encontré esa unidad. Unidades disponibles: ${opciones}.` };
  }
  const { c, u } = matches[0];
  const code = `TR-${randomInt(100000, 999999)}`;
  await pool.query(`INSERT INTO transfer_codes (code, cliente_id, unidad_id, generado_por, expires_at) VALUES ($1,$2,$3,'Liderbot', now() + make_interval(mins => $4))`,
    [code, c.id, u.id, config.transferCodeMinutes]);
  await audit('liderbot', 'codigo_traslado_generado', { code, unidadId: u.id, para: user.username });
  return { ok: true, text: `Código de traslado a ${u.nominativo} (${c.nombre}): ${code}. Válido por ${config.transferCodeMinutes} minutos.` };
}

/** Close the user's active shift (asistencia). */
async function cerrarSesion(user: BotUser, now: Date): Promise<{ ok: boolean; text: string }> {
  let found = false;
  const touched = await tx(c => mutateKey(c, 'asistenciaAgentesLog', (list: Json[]) => list.map(a => {
    if (a.estado === 'Activo' && (a.nombre === user.nombres || user.nombres.includes(a.nombre))) {
      found = true;
      return { ...a, estado: 'Turno Finalizado', horaSalida: hora(now), cerradoPor: 'Liderbot' };
    }
    return a;
  })));
  publish({ type: 'state', ...touched });
  await audit('liderbot', 'turno_cerrado', { usuario: user.username, encontrado: found });
  return found ? { ok: true, text: 'Turno cerrado correctamente.' } : { ok: false, text: 'No hay un turno activo registrado para este usuario.' };
}

/** Read-only information about the user's own assignment. */
async function consultar(tema: string, user: BotUser): Promise<string> {
  const clientes: Json[] = (await getKey('clientes'))?.value || [];
  let cliente: Json = null, unidad: Json = null;
  for (const c of clientes) for (const u of c.unidades || []) if ((u.agentesIds || []).includes(user.id)) { cliente = c; unidad = u; }
  const base = { usuario: user.nombres, perfil: user.perfil, cliente: cliente?.nombre || null, unidad: unidad?.nominativo || null, zona: unidad?.zona || null };
  if (tema === 'horario') {
    // horarioZonas: [{ zona, responsable, blocks: [{ nominativo, dayHeaders, employees: [{ nombre, codes }] }] }]
    const zonas: Json[] = (await getKey('horarioZonas'))?.value || [];
    const words = norm(user.nombres).split(/\s+/).filter(w => w.length > 2);
    for (const z of zonas) for (const b of z.blocks || []) {
      const sameUnit = unidad && norm(String(b.nominativo || '')) === norm(String(unidad.nominativo));
      const emp = (b.employees || []).find((e: Json) => words.filter(w => norm(String(e.nombre)).includes(w)).length >= 2);
      if (sameUnit || emp) {
        const dias = (b.dayHeaders || []).map((d: Json, i: number) => `${d.dayNum}:${emp?.codes?.[i] || ''}`).join(' ');
        return JSON.stringify({ ...base, horario: { zona: z.zona, responsable: z.responsable, unidad: b.nominativo, colaborador: emp?.nombre || null,
          turnos: emp ? dias : 'No se encontró su nombre en el horario de la unidad', leyenda: 'D=día, N=noche, F=libre, V=vacaciones, DD/DN=disponible' } });
      }
    }
    return JSON.stringify({ ...base, horario: 'Sin horario cargado para su unidad' });
  }
  if (tema === 'consignas') {
    const list: Json[] = (await getKey('consignasLog'))?.value || [];
    const pend = list.filter(c => c.Estado !== 'Finalizada' && (!unidad || !c.Unidad || c.Unidad === unidad.nominativo)).slice(0, 10)
      .map(c => ({ asunto: c.Asunto, deQuien: c['De Quién'], aQuien: c['A Quién'], finaliza: c['Fecha Finalización'], estado: c.Estado }));
    return JSON.stringify({ ...base, consignasPendientes: pend });
  }
  if (tema === 'incidencias') {
    const list: Json[] = (await getKey('incidenciasMovil'))?.value || [];
    const mias = list.filter(i => i.agente === user.nombres && i.estado !== 'Finalizado').slice(0, 10)
      .map(i => ({ fecha: i.fecha, asunto: i.asunto, prioridad: i.prioridad, estado: i.estado }));
    return JSON.stringify({ ...base, incidenciasPendientes: mias });
  }
  return JSON.stringify({ ...base, coordenadasUnidad: unidad ? `${unidad.lat}, ${unidad.lng}` : null, responsableZona: unidad?.responsable || null });
}

// ---------------------------------------------------------------- AI tools

function buildTools(user: BotUser, caps: Json, now: Date, state: { escalado: boolean; motivo: string }): AiTool[] {
  const tools: AiTool[] = [];
  const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object' as const, properties, required, additionalProperties: false });
  if (caps.generarCodigos) tools.push({
    def: { name: 'generar_codigo_traslado', description: 'Genera un código temporal (vigencia limitada) para que el usuario que escribe se traslade a otra unidad. Úsalo solo cuando el usuario pida un código de traslado o cambio de unidad y haya indicado la unidad de destino.', strict: true,
      input_schema: obj({ unidad_destino: { type: 'string', description: 'Nombre de la unidad de destino tal como lo dijo el usuario' } }, ['unidad_destino']) },
    run: async i => { state.motivo = 'Código de traslado'; return (await generarCodigo(String(i.unidad_destino || ''), user)).text; },
  });
  if (caps.cerrarSesiones) tools.push({
    def: { name: 'cerrar_sesion_turno', description: 'Cierra el turno (asistencia) activo del usuario que escribe. Úsalo solo si el usuario pide expresamente cerrar su sesión o terminar su turno.', strict: true, input_schema: obj({}, []) },
    run: async () => { state.motivo = 'Cierre de sesión'; return (await cerrarSesion(user, now)).text; },
  });
  if (caps.dialogo !== false) tools.push({
    def: { name: 'consultar', description: 'Consulta información del propio usuario: su unidad y cliente asignados, su horario, consignas pendientes de su unidad o sus incidencias pendientes.', strict: true,
      input_schema: obj({ tema: { type: 'string', enum: ['unidad', 'horario', 'consignas', 'incidencias'] } }, ['tema']) },
    run: async i => { if (state.motivo === 'Consulta') state.motivo = `Consulta de ${i.tema}`; return consultar(String(i.tema), user); },
  });
  tools.push({
    def: { name: 'escalar_administrador', description: 'Deriva la conversación al administrador de la plataforma para contacto inmediato. Úsalo cuando no puedas resolver la solicitud, sea una emergencia o el usuario pida hablar con una persona.', strict: true,
      input_schema: obj({ motivo: { type: 'string', description: 'Resumen breve del motivo' } }, ['motivo']) },
    run: async i => { state.escalado = true; state.motivo = String(i.motivo || 'Escalado').slice(0, 120); return 'Administrador notificado. Indica al usuario que lo contactarán de inmediato.'; },
  });
  return tools;
}

function systemPrompt(user: BotUser, canal: Canal, caps: Json, now: Date) {
  const puede = [caps.generarCodigos && 'generar códigos de traslado de unidad', caps.cerrarSesiones && 'cerrar el turno del usuario', caps.dialogo !== false && 'consultar su unidad, horario, consignas e incidencias'].filter(Boolean).join(', ');
  return `Eres Liderbot, el asistente virtual de App Liderman (Asevig Liderman Cía. Ltda.), empresa de seguridad física en Ecuador.
Atiendes a agentes y supervisores por ${canal === 'whatsapp' ? 'WhatsApp' : canal === 'app' ? 'la app celular' : 'el panel del SOC (prueba del administrador)'}.
Responde en español de Ecuador, breve y claro (1 a 4 frases), con tono cordial y profesional.
Puedes: ${puede || 'solo conversar'}; y escalar al administrador. Usa las herramientas para actuar; nunca inventes códigos, horarios ni datos.
Solo hablas con este usuario y solo sobre su propia información: ${user.nombres} (${user.perfil}). Si pide datos de otras personas, contraseñas o acciones fuera de tus capacidades, explica que no puedes y ofrece escalar.
Ante emergencias o riesgo para personas, indica usar el botón de pánico de la app y escala al administrador.
Fecha y hora actual: ${fecha(now)} ${hora(now)} (Ecuador).`;
}

// ---------------------------------------------------------------- rule-based answers (no AI / degraded)

async function ruleReply(user: BotUser, text: string, caps: Json, now: Date): Promise<BotResult> {
  const t = norm(text);
  if (caps.generarCodigos && /codigo|traslado|cambio de unidad/.test(t)) {
    const clientes: Json[] = (await getKey('clientes'))?.value || [];
    const target = clientes.flatMap(c => (c.unidades || []).map((u: Json) => u)).find((u: Json) => t.includes(norm(String(u.nominativo))));
    if (!target) return { reply: 'Para generar el código indícame el nombre exacto de la unidad de destino.', motivo: 'Código de traslado', estado: 'Cerrado', escalado: false, ia: false };
    return { reply: (await generarCodigo(String(target.nominativo), user)).text, motivo: 'Código de traslado', estado: 'Cerrado', escalado: false, ia: false };
  }
  if (caps.cerrarSesiones && /cerrar sesion|termine turno|fin de turno|cerrar mi sesion|terminar turno/.test(t)) {
    const r = await cerrarSesion(user, now);
    return { reply: r.ok ? 'Sesión cerrada correctamente. Buen descanso.' : r.text, motivo: 'Cierre de sesión', estado: 'Cerrado', escalado: false, ia: false };
  }
  if (caps.dialogo !== false && /hola|buenas|ayuda/.test(t)) {
    return { reply: 'Hola, soy Liderbot. Puedo generar códigos de traslado o cerrar tu sesión de turno. ¿Qué necesitas?', motivo: 'Saludo', estado: 'Cerrado', escalado: false, ia: false };
  }
  return { reply: 'No puedo resolver esta consulta. Ya notifiqué al administrador para que te contacte de inmediato.', motivo: text.slice(0, 120), estado: 'No Atendido', escalado: true, ia: false };
}

// ---------------------------------------------------------------- core

/**
 * Produce Liderbot's answer for one message. Pure decision + actions; recording is done by `recordExchange`.
 */
export async function liderbotReply(args: { canal: Canal; user: BotUser | null | undefined; text: string; history?: ChatTurn[]; now?: Date }): Promise<BotResult> {
  const now = args.now || new Date();
  const cfg = await liderbotConfig();
  const caps = cfg.capabilities || {};
  if (args.canal === 'whatsapp') {
    const active = cfg.enabled !== false && (cfg.schedules || []).some((s: Json) => inSchedule(s, now));
    if (!active) return { reply: null, motivo: 'Fuera de horario', estado: 'Derivado', escalado: false, ia: false };
  } else if (cfg.enabled === false) {
    return { reply: 'Liderbot está desactivado por el administrador. Comunícate con el SOC.', motivo: 'Liderbot desactivado', estado: 'Derivado', escalado: false, ia: false };
  }
  if (!args.user) return { reply: 'No encuentro tu número registrado en App Liderman. Te comunico con el administrador.', motivo: 'Número no registrado', estado: 'No Atendido', escalado: true, ia: false };

  if (aiEnabled()) {
    const state = { escalado: false, motivo: 'Consulta' };
    try {
      const r = await runAssistant({
        system: systemPrompt(args.user, args.canal, caps, now),
        history: (args.history || []).slice(-10),
        text: args.text,
        tools: buildTools(args.user, caps, now, state),
      });
      return { reply: r.text || 'Listo.', motivo: state.motivo, estado: state.escalado ? 'No Atendido' : 'Cerrado', escalado: state.escalado, ia: true };
    } catch (e) {
      if (!(e instanceof AiUnavailable)) console.error('liderbot ai error', (e as Error).message);
      // Degrade safely: rule-based answer, recorded as derived.
      const r = await ruleReply(args.user, args.text, caps, now);
      return { ...r, estado: r.escalado ? 'No Atendido' : 'Derivado', motivo: `${r.motivo} (sin IA)` };
    }
  }
  return ruleReply(args.user, args.text, caps, now);
}

/** Backwards-compatible helper: WhatsApp message from a phone number. */
export async function handleMessage(from: string, text: string, now = new Date()) {
  const usuario = await findUserByPhone(from);
  return { ...(await liderbotReply({ canal: 'whatsapp', user: usuario, text, now })), usuario };
}

/** Write the exchange to attentionLog / liderbotChat / audit, notify SSE, and escalate by WhatsApp. */
export async function recordExchange(e: { canal: Canal; user: BotUser | null | undefined; telefono?: string; text: string; result: BotResult; now?: Date }) {
  const now = e.now || new Date();
  const cfg = await liderbotConfig();
  const quien = e.user?.nombres || (e.telefono ? `+${e.telefono.replace(/\D/g, '')}` : 'Desconocido');
  if (e.result.escalado && cfg.numeroAdmin) {
    await sendWhatsApp(cfg.numeroAdmin, `Liderbot: ${quien} requiere atención inmediata (${e.canal}). Mensaje: "${e.text.slice(0, 200)}"${e.telefono ? ` — Llamar al +${e.telefono.replace(/\D/g, '')}` : ''}`);
  }
  await tx(async c => {
    const a = await mutateKey(c, 'attentionLog', (list: Json[]) => [{
      id: Date.now(), fecha: fecha(now), hora: hora(now), usuario: quien, telefono: e.telefono ? `+${e.telefono.replace(/\D/g, '')}` : '',
      motivo: e.result.motivo, estado: e.result.estado, escalado: e.result.escalado, canal: e.canal, ia: e.result.ia,
    }, ...(Array.isArray(list) ? list : [])].slice(0, 2000));
    const b = await mutateKey(c, 'liderbotChat', (list: Json[]) => [...(Array.isArray(list) ? list : []),
      { from: 'user', text: e.text.slice(0, 500), time: hora(now), usuario: quien, canal: e.canal },
      ...(e.result.reply ? [{ from: 'bot', text: e.result.reply.slice(0, 1000), time: hora(now), canal: e.canal }] : []),
    ].slice(-200));
    publish({ type: 'state', ...a }); publish({ type: 'state', ...b });
  });
  await audit('liderbot', `mensaje_${e.canal}`, { usuario: e.user?.username || null, estado: e.result.estado, escalado: e.result.escalado, ia: e.result.ia });
}

function validSignature(raw: string, header: string | undefined) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // signature check enabled when the app secret is configured
  if (!header?.startsWith('sha256=')) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
  const got = Buffer.from(header.slice(7));
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/** Sanitize client-provided chat history: plain text turns only, bounded. */
function parseHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatTurn[] = [];
  for (const t of raw.slice(-10)) {
    const role = (t as Json)?.role, text = (t as Json)?.text;
    if ((role === 'user' || role === 'assistant') && typeof text === 'string' && text.trim()) out.push({ role, text: text.slice(0, 1000) });
  }
  // The API needs the conversation to start with a user turn and alternate.
  while (out.length && out[0].role !== 'user') out.shift();
  const alt: ChatTurn[] = [];
  for (const t of out) if (!alt.length || alt[alt.length - 1].role !== t.role) alt.push(t);
  if (alt.length && alt[alt.length - 1].role === 'user') alt.pop();
  return alt;
}

const chatSchema = {
  body: {
    type: 'object', required: ['message'],
    properties: { message: { type: 'string', minLength: 1, maxLength: 1000 }, history: { type: 'array', maxItems: 20 } },
  },
};

export async function liderbotRoutes(app: FastifyInstance) {
  app.get('/api/liderbot/webhook', async (req, reply) => {
    const q = req.query as Record<string, string>;
    if (q['hub.mode'] === 'subscribe' && config.whatsapp.verifyToken && q['hub.verify_token'] === config.whatsapp.verifyToken) return reply.type('text/plain').send(q['hub.challenge']);
    return reply.code(403).send('forbidden');
  });

  app.post('/api/liderbot/webhook', async (req, reply) => {
    if (!validSignature(JSON.stringify(req.body), req.headers['x-hub-signature-256'] as string | undefined)) return reply.code(401).send();
    const body = req.body as Json;
    const messages: Json[] = body?.entry?.flatMap((e: Json) => e.changes?.flatMap((c: Json) => c.value?.messages || []) || []) || [];
    for (const m of messages) {
      if (m.type !== 'text') continue;
      const now = new Date();
      const text = String(m.text?.body || '').slice(0, 1000);
      const user = await findUserByPhone(String(m.from));
      const result = await liderbotReply({ canal: 'whatsapp', user, text, now });
      if (result.reply) await sendWhatsApp(m.from, result.reply);
      await recordExchange({ canal: 'whatsapp', user, telefono: String(m.from), text, result, now });
    }
    return { ok: true };
  });

  /** In-app chat for the logged-in agent / supervisor. */
  app.post('/api/liderbot/chat', { preHandler: authenticate, schema: chatSchema, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async req => {
    const { message, history } = req.body as { message: string; history?: unknown };
    const result = await liderbotReply({ canal: 'app', user: req.user, text: message, history: parseHistory(history) });
    await recordExchange({ canal: 'app', user: req.user, text: message, result });
    return { reply: result.reply, estado: result.estado, escalado: result.escalado, ia: result.ia };
  });

  /** SOC panel: the administrator tests Liderbot (acts on the administrator's own account). */
  app.post('/api/liderbot/probar', { preHandler: [authenticate, requireAdmin], schema: chatSchema, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async req => {
    const { message, history } = req.body as { message: string; history?: unknown };
    const result = await liderbotReply({ canal: 'panel', user: req.user, text: message, history: parseHistory(history) });
    await recordExchange({ canal: 'panel', user: req.user, text: message, result });
    return { reply: result.reply, estado: result.estado, escalado: result.escalado, ia: result.ia };
  });

  app.get('/api/liderbot/status', { preHandler: authenticate }, async () => ({ ia: aiEnabled(), modelo: aiEnabled() ? aiModel() : null }));
}
