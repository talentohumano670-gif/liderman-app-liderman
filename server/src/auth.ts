import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { findById, findByUsername, isAdmin, verifyPassword, needsRehash, hashPassword, toSocUser } from './users.ts';
import type { DbUser } from './users.ts';
import { audit, pool } from './db.ts';

/**
 * Authentication (proforma §7: A.5.15–A.8.5, OWASP A04/A07, M1/M3):
 *  - short-lived access JWT (15 min) bound to a server-side session;
 *  - rotating refresh token (30 days) stored only as a SHA-256 hash; reuse of an old one revokes the session;
 *  - sessions per device, revocable by the administrator (Ecosistema Móvil) and on password change;
 *  - progressive lockout after repeated failed logins.
 */
declare module 'fastify' {
  interface FastifyRequest { user: DbUser & { iat?: number }; sid?: string }
}
declare module '@fastify/jwt' {
  interface FastifyJWT { payload: { sub: number; sid: string }; user: DbUser }
}

const ACCESS_TTL = '15m';
const REFRESH_DAYS = 30;
const MAX_ATTEMPTS = 5;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const newRefresh = () => randomBytes(48).toString('base64url');

/** Verify the bearer token (or ?token= for EventSource), the session and the user. */
export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  try {
    const q = req.query as { token?: string } | undefined;
    if (!req.headers.authorization && q?.token) req.headers.authorization = `Bearer ${q.token}`;
    const payload = await req.jwtVerify<{ sub: number; sid: string }>();
    const { rows } = await pool.query('SELECT revoked_at FROM sesiones WHERE id = $1', [payload.sid]);
    if (!rows[0] || rows[0].revoked_at) return reply.code(401).send({ error: 'La sesión fue cerrada. Ingrese nuevamente.' });
    const user = await findById(Number(payload.sub));
    if (!user || !user.activo) return reply.code(401).send({ error: 'Usuario inactivo o inexistente' });
    req.user = user;
    req.sid = payload.sid;
  } catch {
    return reply.code(401).send({ error: 'Sesión inválida o expirada' });
  }
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!isAdmin(req.user)) return reply.code(403).send({ error: 'Solo el administrador puede realizar esta acción' });
}

export const publicUser = (u: DbUser) => toSocUser(u);

async function issueTokens(reply: FastifyReply, user: DbUser, sid: string) {
  const refreshToken = newRefresh();
  await pool.query(`UPDATE sesiones SET prev_hash = refresh_hash, refresh_hash = $2, last_used = now(),
    expires_at = now() + make_interval(days => $3) WHERE id = $1`, [sid, sha(refreshToken), REFRESH_DAYS]);
  const token = await reply.jwtSign({ sub: user.id, sid }, { expiresIn: ACCESS_TTL });
  return { token, refreshToken, expiresIn: 900 };
}

const loginBody = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(200),
  deviceId: z.string().max(100).optional(),
  deviceLabel: z.string().max(200).optional(),
  canal: z.enum(['web', 'app']).optional(),
});

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', { config: { rateLimit: { max: Number(process.env.LOGIN_RATE_LIMIT || 10), timeWindow: '1 minute' } } }, async (req, reply) => {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });
    const { username, password, deviceId, deviceLabel, canal } = parsed.data;
    const user = await findByUsername(username.trim());
    const generic = () => reply.code(401).send({ error: 'Usuario o contraseña incorrectos' });
    if (!user || !user.activo) { await audit(username, 'login_fallido'); return generic(); }
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const mins = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000);
      await audit(user.username, 'login_bloqueado');
      return reply.code(423).send({ error: `Cuenta bloqueada por intentos fallidos. Intente en ${mins} min o contacte al administrador.` });
    }
    if (!(await verifyPassword(password, user.password_hash))) {
      const attempts = user.failed_attempts + 1;
      // Progressive lockout: 15 min at 5 failures, doubling for every 5 more (max 24 h).
      const lockMins = attempts >= MAX_ATTEMPTS ? Math.min(15 * 2 ** Math.floor((attempts - MAX_ATTEMPTS) / MAX_ATTEMPTS), 1440) : 0;
      await pool.query(`UPDATE usuarios SET failed_attempts = $2, locked_until = CASE WHEN $3::int > 0 THEN now() + make_interval(mins => $3::int) ELSE locked_until END WHERE id = $1`,
        [user.id, attempts, attempts % MAX_ATTEMPTS === 0 ? lockMins : 0]);
      await audit(user.username, 'login_fallido', { intentos: attempts });
      return generic();
    }
    await pool.query('UPDATE usuarios SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [user.id]);
    if (needsRehash(user.password_hash)) await pool.query('UPDATE usuarios SET password_hash = $2 WHERE id = $1', [user.id, await hashPassword(password)]);
    const sid = randomUUID();
    await pool.query(`INSERT INTO sesiones (id, usuario_id, device_id, device_label, canal, refresh_hash, ip, expires_at)
      VALUES ($1,$2,$3,$4,$5,'',$6, now())`, [sid, user.id, deviceId || null, deviceLabel || null, canal || 'web', req.ip]);
    const tokens = await issueTokens(reply, user, sid);
    await audit(user.username, 'login', { canal: canal || 'web', dispositivo: deviceLabel || null });
    return { ...tokens, user: publicUser(user) };
  });

  /** Exchange a refresh token for a new pair (rotation). Reusing an already-rotated token revokes the session. */
  app.post('/api/auth/refresh', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const rt = String((req.body as { refreshToken?: string })?.refreshToken || '');
    if (!rt) return reply.code(401).send({ error: 'Sesión expirada' });
    const h = sha(rt);
    const { rows } = await pool.query('SELECT * FROM sesiones WHERE refresh_hash = $1 OR prev_hash = $1', [h]);
    const s = rows[0];
    if (!s || s.revoked_at || new Date(s.expires_at) < new Date()) return reply.code(401).send({ error: 'Sesión expirada. Ingrese nuevamente.' });
    if (s.prev_hash === h && s.refresh_hash !== h) {
      await pool.query(`UPDATE sesiones SET revoked_at = now(), revoked_by = 'reuso de token' WHERE id = $1`, [s.id]);
      await audit(null, 'refresh_token_reutilizado', { sesion: s.id });
      return reply.code(401).send({ error: 'Sesión cerrada por seguridad. Ingrese nuevamente.' });
    }
    const user = await findById(s.usuario_id);
    if (!user || !user.activo) return reply.code(401).send({ error: 'Usuario inactivo' });
    return { ...(await issueTokens(reply, user, s.id)), user: publicUser(user) };
  });

  app.post('/api/auth/logout', { preHandler: authenticate }, async req => {
    await pool.query(`UPDATE sesiones SET revoked_at = now(), revoked_by = 'cierre de sesión' WHERE id = $1`, [req.sid]);
    await audit(req.user.username, 'logout');
    return { ok: true };
  });

  app.get('/api/auth/me', { preHandler: authenticate }, async req => ({ user: publicUser(req.user) }));

  // ----- Ecosistema Móvil: active sessions per device, remote close (admin) -----
  app.get('/api/sessions', { preHandler: [authenticate, requireAdmin] }, async () => (await pool.query(`
    SELECT s.id, s.usuario_id, u.nombres, u.perfil, s.device_id, s.device_label, s.canal, s.ip, s.created_at, s.last_used
    FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.revoked_at IS NULL AND s.expires_at > now() ORDER BY s.last_used DESC LIMIT 500`)).rows);

  app.post('/api/sessions/:id/revoke', { preHandler: [authenticate, requireAdmin] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!/^[0-9a-f-]{36}$/i.test(id)) return reply.code(400).send({ error: 'Id inválido' });
    const { rows } = await pool.query(`UPDATE sesiones SET revoked_at = now(), revoked_by = $2 WHERE id = $1 AND revoked_at IS NULL RETURNING usuario_id`, [id, `admin:${req.user.username}`]);
    if (!rows[0]) return reply.code(404).send({ error: 'Sesión no encontrada' });
    await pool.query(`UPDATE presencia SET activo = false, desde = now() WHERE usuario_id = $1`, [rows[0].usuario_id]);
    await audit(req.user.username, 'sesion_cerrada_remotamente', { sesion: id, usuario: rows[0].usuario_id });
    return { ok: true };
  });

  /** Administrator unlocks an account blocked by failed attempts. */
  app.post('/api/users/:id/unlock', { preHandler: [authenticate, requireAdmin] }, async req => {
    const id = Number((req.params as { id: string }).id);
    await pool.query('UPDATE usuarios SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [id]);
    await audit(req.user.username, 'usuario_desbloqueado', { usuario: id });
    return { ok: true };
  });
}
