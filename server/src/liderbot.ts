/**
 * Liderbot — WhatsApp Business (Meta Cloud API) webhook.
 *
 * Meta calls GET /api/liderbot/webhook to verify (hub.verify_token = WHATSAPP_VERIFY_TOKEN) and
 * POST /api/liderbot/webhook for each incoming message. The bot answers only when enabled and inside
 * one of the configured schedules, resolves the enabled capabilities, and escalates everything else to
 * the administrator's number. Every conversation is written to `attentionLog` / `liderbotChat`.
 */
import type { FastifyInstance } from 'fastify';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { config } from './config.ts';
import { pool, tx, audit } from './db.ts';
import { getKey, mutateKey } from './state.ts';
import type { Json } from './state.ts';
import { publish } from './events.ts';
import { fecha, hora } from './projections.ts';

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

async function sendWhatsApp(to: string, text: string) {
  const { token, phoneNumberId } = config.whatsapp;
  if (!token || !phoneNumberId) return false;
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: to.replace(/\D/g, ''), type: 'text', text: { body: text } }),
  });
  return res.ok;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Decide the reply for one incoming message. Pure apart from DB lookups; exported for tests. */
export async function handleMessage(from: string, text: string, now = new Date()) {
  const cfg: Json = (await getKey('liderbot'))?.value || {};
  const digits = from.replace(/\D/g, '');
  const { rows } = await pool.query(`SELECT id, nombres FROM usuarios WHERE activo AND regexp_replace(coalesce(telefono,''), '\\D', '', 'g') LIKE '%' || right($1, 9)`, [digits]);
  const usuario = rows[0];
  const t = norm(text);
  const active = cfg.enabled !== false && (cfg.schedules || []).some((s: Json) => inSchedule(s, now));
  if (!active) return { reply: null as string | null, motivo: 'Fuera de horario', estado: 'Derivado', escalado: false, usuario };
  const caps = cfg.capabilities || {};
  if (!usuario) return { reply: 'No encuentro tu número registrado en App Liderman. Te comunico con el administrador.', motivo: 'Número no registrado', estado: 'No Atendido', escalado: true, usuario };

  if (caps.generarCodigos && /codigo|traslado|cambio de unidad/.test(t)) {
    const clientes: Json[] = (await getKey('clientes'))?.value || [];
    const target = clientes.flatMap(c => (c.unidades || []).map((u: Json) => ({ c, u }))).find(({ u }) => t.includes(norm(u.nominativo)));
    if (!target) return { reply: 'Para generar el código indícame el nombre exacto de la unidad de destino.', motivo: 'Código de traslado', estado: 'Cerrado', escalado: false, usuario };
    const code = `TR-${randomInt(100000, 999999)}`;
    await pool.query(`INSERT INTO transfer_codes (code, cliente_id, unidad_id, generado_por, expires_at) VALUES ($1,$2,$3,'Liderbot', now() + make_interval(mins => $4))`,
      [code, target.c.id, target.u.id, config.transferCodeMinutes]);
    return { reply: `Código de traslado a ${target.u.nominativo}: ${code}. Válido por ${config.transferCodeMinutes} minutos.`, motivo: 'Código de traslado', estado: 'Cerrado', escalado: false, usuario };
  }
  if (caps.cerrarSesiones && /cerrar sesion|termine turno|fin de turno|cerrar mi sesion/.test(t)) {
    await tx(c => mutateKey(c, 'asistenciaAgentesLog', (list: Json[]) => list.map(a =>
      a.estado === 'Activo' && usuario.nombres.includes(a.nombre) ? { ...a, estado: 'Turno Finalizado', horaSalida: hora(now), tiempoLabor: a.tiempoLabor, cerradoPor: 'Liderbot' } : a)));
    publish({ type: 'state', key: 'asistenciaAgentesLog', version: Date.now() });
    return { reply: 'Sesión cerrada correctamente. Buen descanso.', motivo: 'Cierre de sesión', estado: 'Cerrado', escalado: false, usuario };
  }
  if (caps.dialogo && /hola|buenas|ayuda/.test(t)) {
    return { reply: 'Hola, soy Liderbot. Puedo generar códigos de traslado o cerrar tu sesión de turno. ¿Qué necesitas?', motivo: 'Saludo', estado: 'Cerrado', escalado: false, usuario };
  }
  return { reply: 'No puedo resolver esta consulta. Ya notifiqué al administrador para que te contacte de inmediato.', motivo: text.slice(0, 120), estado: 'No Atendido', escalado: true, usuario };
}

function validSignature(raw: string, header: string | undefined) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // signature check enabled when the app secret is configured
  if (!header?.startsWith('sha256=')) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(raw).digest('hex'));
  const got = Buffer.from(header.slice(7));
  return expected.length === got.length && timingSafeEqual(expected, got);
}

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
      const r = await handleMessage(String(m.from), String(m.text?.body || ''), now);
      if (r.reply) await sendWhatsApp(m.from, r.reply);
      const cfg: Json = (await getKey('liderbot'))?.value || {};
      if (r.escalado && cfg.numeroAdmin) await sendWhatsApp(cfg.numeroAdmin, `Liderbot: ${r.usuario?.nombres || m.from} requiere atención inmediata. Mensaje: "${String(m.text?.body).slice(0, 200)}" — Llamar al ${m.from}`);
      await tx(async c => {
        const a = await mutateKey(c, 'attentionLog', (list: Json[]) => [{ id: Date.now(), fecha: fecha(now), hora: hora(now), usuario: r.usuario?.nombres || `+${m.from}`, telefono: `+${m.from}`, motivo: r.motivo, estado: r.estado, escalado: r.escalado }, ...list]);
        const b = await mutateKey(c, 'liderbotChat', (list: Json[]) => [...list, { from: 'user', text: String(m.text?.body).slice(0, 500), time: hora(now) }, ...(r.reply ? [{ from: 'bot', text: r.reply, time: hora(now) }] : [])].slice(-200));
        publish({ type: 'state', ...a }); publish({ type: 'state', ...b });
      });
      await audit('liderbot', 'mensaje_whatsapp', { from: m.from, estado: r.estado, escalado: r.escalado });
    }
    return { ok: true };
  });
}
