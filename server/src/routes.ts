import type { FastifyInstance } from 'fastify';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { pool, tx, audit } from './db.ts';
import { authenticate, requireAdmin, publicUser } from './auth.ts';
import { getAll, getKey, putKey, mutateKey, VersionConflict, ADMIN_ONLY_KEYS, TRANSIENT_KEY } from './state.ts';
import type { Json } from './state.ts';
import { listUsers, upsertUsersFromSoc, isAdmin, PolicyError } from './users.ts';
import type { DbUser } from './users.ts';
import { applyOp, opSchema, Forbidden, fecha, hora } from './projections.ts';
import { bus, publish } from './events.ts';
import type { BusEvent } from './events.ts';
import { config } from './config.ts';
import { newEventsPushPayloads, sendPushToAll, sendPushToSupervision } from './push.ts';
import { findInvalidUpload } from './uploads.ts';
import { securityAlert } from './security.ts';

const KEY_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;

/** Does a unit's "responsable" name refer to this user? ("Jorge Salas" ↔ "Salas Rengifo Jorge"). */
const isResponsable = (responsable: string, user: DbUser) => {
  const words = String(responsable || '').toLowerCase().split(/\s+/).filter(Boolean);
  const nombre = user.nombres.toLowerCase();
  return words.length > 0 && words.every(w => nombre.includes(w));
};

export async function apiRoutes(app: FastifyInstance) {
  app.get('/api/health', async () => {
    await pool.query('SELECT 1');
    return { ok: true, time: new Date().toISOString() };
  });

  // ---------- SOC state (collections) ----------
  app.get('/api/state', { preHandler: authenticate }, async req => {
    const all = await getAll();
    const out: Record<string, { value: Json; version: number }> = {};
    for (const [k, v] of Object.entries(all)) if (!ADMIN_ONLY_KEYS.has(k)) out[k] = v;
    if (isAdmin(req.user)) out.users = { value: await listUsers(), version: 0 };
    return out;
  });

  app.get('/api/state/:key', { preHandler: authenticate }, async (req, reply) => {
    const { key } = req.params as { key: string };
    if (key === 'users') return isAdmin(req.user) ? { value: await listUsers(), version: 0 } : reply.code(403).send({ error: 'No autorizado' });
    return (await getKey(key)) || { value: null, version: 0 };
  });

  app.put('/api/state/:key', { preHandler: [authenticate, requireAdmin], bodyLimit: 25 * 1024 * 1024 }, async (req, reply) => {
    const { key } = req.params as { key: string };
    const body = req.body as { value: Json; version?: number };
    if (!KEY_RE.test(key) || TRANSIENT_KEY.test(key)) return reply.code(400).send({ error: 'Clave inválida' });
    if (body?.value === undefined) return reply.code(400).send({ error: 'Falta value' });
    const bad = findInvalidUpload(body.value);
    if (bad) {
      securityAlert('archivo_rechazado', `${key}: ${bad}`, { usuario: req.user.username, ip: req.ip }).catch(() => {});
      return reply.code(400).send({ error: `Archivo rechazado — ${bad}` });
    }
    if (key === 'users') {
      if (!Array.isArray(body.value)) return reply.code(400).send({ error: 'users debe ser una lista' });
      let credentials;
      try { credentials = await tx(c => upsertUsersFromSoc(c, body.value)); }
      catch (e) { if (e instanceof PolicyError) return reply.code(400).send({ error: e.message }); throw e; }
      await audit(req.user.username, 'usuarios_actualizados', { nuevos: credentials.map(c => c.username) });
      publish({ type: 'state', key: 'users', version: Date.now() });
      return { version: 0, value: await listUsers(), credentials };
    }
    try {
      const prevEvents = key === 'events' ? (await getKey('events'))?.value : undefined;
      const version = await putKey(key, body.value, body.version);
      // New Feed de Impacto avisos → push notification to the phones.
      if (key === 'events') for (const p of newEventsPushPayloads(prevEvents, body.value)) sendPushToAll(p).catch(() => {});
      return { version };
    } catch (e) {
      if (e instanceof VersionConflict) {
        const cur = await getKey(key);
        return reply.code(409).send({ error: 'Conflicto de versión', current: cur });
      }
      throw e;
    }
  });

  // ---------- Offline-first sync from phones ----------
  app.post('/api/sync', { preHandler: authenticate, bodyLimit: 30 * 1024 * 1024 }, async (req, reply) => {
    const parsed = z.object({ ops: z.array(z.any()).max(200) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Formato inválido' });
    const results = [];
    for (const raw of parsed.data.ops) {
      const op = opSchema.safeParse(raw);
      if (!op.success) { results.push({ uuid: raw?.uuid, action: raw?.action, status: 'rejected', error: 'Operación inválida' }); continue; }
      try {
        const r = await tx(c => applyOp(c, req.user, op.data));
        r.touched.forEach(t => publish({ type: 'state', ...t }));
        if (op.data.tipo === 'alerta' && !r.duplicate) {
          publish({ type: 'alerta', tipo: String(op.data.data.tipo || 'PÁNICO'), usuario: req.user.nombres, cliente: '', at: op.data.at });
          sendPushToSupervision({ title: String(op.data.data.tipo || 'PÁNICO'), body: `${req.user.nombres} activó una alerta`, url: 'app.html', tag: `alerta-${op.data.uuid}` }).catch(() => {});
        }
        results.push({ uuid: op.data.uuid, action: op.data.action, status: r.duplicate ? 'duplicate' : 'ok' });
      } catch (e) {
        if (e instanceof Forbidden) {
          if (/rechazad/.test(e.message)) securityAlert('archivo_rechazado', `${op.data.tipo}: ${e.message}`, { usuario: req.user.username, ip: req.ip }).catch(() => {});
          results.push({ uuid: op.data.uuid, action: op.data.action, status: 'rejected', error: e.message });
        }
        else { req.log.error(e); results.push({ uuid: op.data.uuid, action: op.data.action, status: 'error', error: 'Error del servidor, se reintentará' }); }
      }
    }
    return { results };
  });

  // ---------- Mobile bootstrap: everything the phone needs for its user ----------
  app.get('/api/mobile/bootstrap', { preHandler: authenticate }, async req => {
    const u = req.user;
    const st = await getAll();
    const val = (k: string) => st[k]?.value ?? [];
    const clientes: Json[] = val('clientes');
    let cliente: Json = null, unidad: Json = null;
    for (const c of clientes) for (const un of c.unidades || []) if ((un.agentesIds || []).includes(u.id)) { cliente = c; unidad = un; }
    const zona = unidad?.zona;
    const horarioZonas: Json[] = val('horarioZonas');
    const horario = horarioZonas.find(h => zona && (h.zona === zona || String(h.zona).toLowerCase() === String(zona).toLowerCase())) || horarioZonas[0] || null;
    const atUnit = (x: Json) => !unidad || !x.unidad || x.unidad === unidad.nominativo || x.cliente === unidad.nominativo;
    const users: DbUser[] = (await pool.query('SELECT * FROM usuarios WHERE activo')).rows;
    const asistencia: Json[] = val('asistenciaAgentesLog');
    const activos = new Set(asistencia.filter(a => a.estado === 'Activo').map(a => a.nombre));

    // Líder Zonal / Supervisor: the units they are responsible for.
    const zonal = clientes.map(c => ({
      id: c.id, nombre: c.nombre, logo: c.logo || '',
      unidades: (c.unidades || []).filter((un: Json) => isResponsable(un.responsable, u)).map((un: Json) => ({
        ...un,
        agentes: (un.agentesIds || []).map((id: number) => {
          const a = users.find(x => x.id === id);
          return a && { id: a.id, nombres: a.nombres, foto: a.foto || '', perfil: a.perfil, activo: activos.has(a.nombres) || asistencia.some(r => r.estado === 'Activo' && a.nombres.includes(r.nombre)) };
        }).filter(Boolean),
      })),
    })).filter(c => c.unidades.length);
    const zonalUnidades = new Set(zonal.flatMap(c => c.unidades.map((un: Json) => un.nominativo)));

    return {
      user: publicUser(u),
      serverTime: new Date().toISOString(),
      cliente: cliente && { id: cliente.id, nombre: cliente.nombre, lat: cliente.lat, lng: cliente.lng, logo: cliente.logo || '' },
      unidad,
      horario,
      catalogo: { categorias: val('incCategorias'), areas: val('incAreas') },
      eventos: (val('events') as Json[]).filter(e => !cliente || !e.destinatarios?.length || e.destinatarios.some((d: string) => d === cliente.nombre || d === zona || /tod/i.test(d))),
      colaboradores: (val('colaboradores') as Json[]).filter(c => !unidad || c.unidadId === unidad.id),
      enSede: {
        visitas: (val('bitacoras') as Json[]).filter(b => b.estado === 'En Sede' && atUnit(b)),
        vehiculos: (val('vehicularLog') as Json[]).filter(v => v.horaSalida === '—' && atUnit(v)),
        empleados: (val('empleadosLog') as Json[]).filter(e => e.horaSalida === '—' && atUnit(e)),
      },
      asistenciaActiva: asistencia.find(a => a.estado === 'Activo' && (a.nombre === u.nombres || u.nombres.includes(a.nombre))) || null,
      consignas: (val('consignasLog') as Json[]).filter(atUnit),
      rondas: (val('rondas') as Json[]).filter(r => r.agente === u.nombres || zonalUnidades.has(r.unidad)),
      incidencias: (val('incidenciasMovil') as Json[]).filter(i => i.agente === u.nombres || zonalUnidades.has(i.unidad)),
      zonal,
      numeroAdmin: (st.liderbot?.value as Json)?.numeroAdmin || '',
      liderbotNumero: (st.liderbot?.value as Json)?.enabled === false ? '' : (st.liderbot?.value as Json)?.numero || '',
      asistenciaHistorial: asistencia.filter(a => a.nombre === u.nombres || u.nombres.includes(a.nombre)).slice(0, 30),
    };
  });

  // ---------- Presence (app session open / closed) ----------
  app.post('/api/presence', { preHandler: authenticate }, async (req, reply) => {
    const body = (req.body as Json) || {};
    const estado = body.estado;
    if (estado !== 'activo' && estado !== 'inactivo') return reply.code(400).send({ error: 'estado inválido' });
    const activo = estado === 'activo';
    // The app sends its current position with "activo", so the Radar shows the user at once.
    const lat = Number(body.lat), lng = Number(body.lng);
    const hasPos = activo && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
    await pool.query(`INSERT INTO presencia (usuario_id, activo, desde, last_seen) VALUES ($1, $2, now(), now())
      ON CONFLICT (usuario_id) DO UPDATE SET activo = $2, last_seen = now(),
        desde = CASE WHEN presencia.activo = $2 THEN presencia.desde ELSE now() END`, [req.user.id, activo]);
    if (hasPos) {
      await pool.query('INSERT INTO gps_posiciones (usuario_id, lat, lng, accuracy, recorded_at) VALUES ($1,$2,$3,$4, now())',
        [req.user.id, lat, lng, Number.isFinite(Number(body.accuracy)) ? Number(body.accuracy) : null]);
    }
    await audit(req.user.username, activo ? 'app_sesion_abierta' : 'app_sesion_cerrada');
    publish({ type: 'gps', usuarioId: req.user.id, lat: hasPos ? lat : 0, lng: hasPos ? lng : 0, at: new Date().toISOString() });
    return { ok: true };
  });

  // ---------- GPS ----------
  app.post('/api/gps', { preHandler: authenticate }, async (req, reply) => {
    const parsed = z.object({ points: z.array(z.object({ uuid: z.string().uuid(), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().optional(), at: z.string().datetime({ offset: true }) })).max(500) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Formato inválido' });
    for (const p of parsed.data.points) {
      await pool.query('INSERT INTO gps_posiciones (client_uuid, usuario_id, lat, lng, accuracy, recorded_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING',
        [p.uuid, req.user.id, p.lat, p.lng, p.accuracy ?? null, p.at]);
    }
    await pool.query(`UPDATE presencia SET last_seen = now() WHERE usuario_id = $1`, [req.user.id]);
    const last = parsed.data.points.at(-1);
    if (last) publish({ type: 'gps', usuarioId: req.user.id, lat: last.lat, lng: last.lng, at: last.at });
    return { saved: parsed.data.points.length };
  });

  /** Last known position + today's trail for every field user (Radar Operativo). */
  app.get('/api/gps/live', { preHandler: authenticate }, async () => {
    const { rows } = await pool.query(`
      SELECT u.id, u.nombres, u.perfil, u.foto, p.activo, p.desde, p.last_seen,
        (SELECT json_agg(json_build_object('lat', g.lat, 'lng', g.lng, 'at', g.recorded_at) ORDER BY g.recorded_at)
           FROM gps_posiciones g WHERE g.usuario_id = u.id AND g.recorded_at > now() - interval '24 hours') AS trail
      FROM usuarios u LEFT JOIN presencia p ON p.usuario_id = u.id
      WHERE u.activo AND u.tipo = 'liderman' AND u.perfil <> 'Administrador' ORDER BY u.nombres`);
    return rows.map(r => ({ ...r, trail: r.trail || [] }));
  });

  // ---------- CyberKey transfer codes (20 minutes) ----------
  app.post('/api/transfer-codes', { preHandler: [authenticate, requireAdmin] }, async (req, reply) => {
    const b = z.object({ clienteId: z.coerce.number(), unidadId: z.coerce.number(), generadoPor: z.enum(['Administrador', 'Liderbot']).default('Administrador') }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Datos inválidos' });
    const code = `TR-${randomInt(100000, 999999)}`;
    const { rows } = await pool.query(
      `INSERT INTO transfer_codes (code, cliente_id, unidad_id, generado_por, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(mins => $5)) RETURNING *`,
      [code, b.data.clienteId, b.data.unidadId, b.data.generadoPor, config.transferCodeMinutes]);
    await audit(req.user.username, 'codigo_traslado_generado', { code, ...b.data });
    return rows[0];
  });

  app.get('/api/transfer-codes', { preHandler: [authenticate, requireAdmin] }, async () =>
    (await pool.query(`SELECT *, now() AS server_now FROM transfer_codes ORDER BY created_at DESC LIMIT 100`)).rows);

  /** An agent enters a code to move to another unit. Valid once, within 20 minutes. */
  app.post('/api/transfer-codes/redeem', { preHandler: authenticate, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = String((req.body as Json)?.code || '').trim().toUpperCase();
    const result = await tx(async c => {
      const { rows } = await c.query(`SELECT * FROM transfer_codes WHERE code = $1 FOR UPDATE`, [code]);
      const tc = rows[0];
      if (!tc) return { error: 'Código inexistente' };
      if (tc.used_at) return { error: 'El código ya fue utilizado' };
      if (new Date(tc.expires_at) < new Date()) return { error: 'El código expiró (vigencia de 20 minutos)' };
      const touched = await mutateKey(c, 'clientes', (list: Json[]) => list.map(cl => ({
        ...cl,
        unidades: (cl.unidades || []).map((un: Json) => {
          const ids: number[] = (un.agentesIds || []).filter((id: number) => id !== req.user.id);
          return un.id === tc.unidad_id ? { ...un, agentesIds: [...ids, req.user.id] } : { ...un, agentesIds: ids };
        }),
      })));
      await c.query(`UPDATE transfer_codes SET used_at = now(), used_by = $2 WHERE code = $1`, [code, req.user.id]);
      return { ok: true, touched };
    });
    if ('error' in result) return reply.code(400).send(result);
    publish({ type: 'state', ...result.touched });
    await audit(req.user.username, 'traslado_aplicado', { code });
    return { ok: true };
  });

  // ---------- Audit ----------
  app.get('/api/audit', { preHandler: [authenticate, requireAdmin] }, async () =>
    (await pool.query(`SELECT * FROM audit_log ORDER BY at DESC LIMIT 500`)).rows);

  // ---------- Live stream (Server-Sent Events) ----------
  app.get('/api/stream', { preHandler: authenticate }, (req, reply) => {
    reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    reply.raw.write(`event: hello\ndata: {}\n\n`);
    const admin = isAdmin(req.user);
    const onEvent = (e: BusEvent) => {
      if (e.type === 'state' && ADMIN_ONLY_KEYS.has(e.key) && !admin) return;
      reply.raw.write(`data: ${JSON.stringify(e)}\n\n`);
    };
    bus.on('event', onEvent);
    const ping = setInterval(() => reply.raw.write(': ping\n\n'), 25000);
    req.raw.on('close', () => { bus.off('event', onEvent); clearInterval(ping); });
  });

  // Exposed for tests/tools: format helpers in server time zone.
  app.get('/api/time', async () => ({ fecha: fecha(new Date()), hora: hora(new Date()) }));
}
