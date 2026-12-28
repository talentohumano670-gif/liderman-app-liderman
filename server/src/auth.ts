import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { findById, findByUsername, isAdmin, verifyPassword, needsRehash, hashPassword, toSocUser } from './users.ts';
import type { DbUser } from './users.ts';
import { audit, pool } from './db.ts';
import { securityAlert } from './security.ts';
import type { AlertaTipo } from './security.ts';
import { generateSecret, verifyTotp, otpauthUrl, sealSecret, openSecret, generateRecoveryCodes, hashRecovery } from './totp.ts';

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

/** Fire-and-forget security alert: never delays or breaks the response. */
const alert = (tipo: AlertaTipo, detalle: string, opts: { usuario?: string | null; ip?: string; key?: string } = {}) => {
  securityAlert(tipo, detalle, opts).catch(() => {});
};

/** Sliding-window counter in memory: returns how many hits `key` had within `windowMs` (including this one). */
const windows = new Map<string, number[]>();
function hit(key: string, windowMs: number) {
  const now = Date.now();
  const list = (windows.get(key) || []).filter(t => t > now - windowMs);
  list.push(now);
  windows.set(key, list);
  if (windows.size > 10000) for (const [k, v] of windows) if (!v.some(t => t > now - windowMs)) windows.delete(k);
  return list.length;
}

/** Counts a failed login from this IP; ≥10 in 15 min raises an alert (once per 10 min per IP). */
function failedFromIp(ip: string, username: string) {
  if (hit(`ip:${ip}`, 15 * 60 * 1000) >= 10) alert('muchos_intentos_fallidos', `Intentos fallidos repetidos desde la misma dirección (último usuario: ${username})`, { ip, key: ip });
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!isAdmin(req.user)) {
    if (hit(`deny:${req.user.id}`, 10 * 60 * 1000) >= 5) alert('acceso_denegado_repetido', `${req.user.username} intentó varias acciones de administrador sin permiso (${req.method} ${req.url.split('?')[0]})`, { usuario: req.user.username, ip: req.ip });
    return reply.code(403).send({ error: 'Solo el administrador puede realizar esta acción' });
  }
}

const require2faSetup = (u: DbUser) => (process.env.REQUIRE_ADMIN_2FA || 'false') === 'true' && isAdmin(u) && !u.totp_enabled;

export const publicUser = (u: DbUser) => ({ ...toSocUser(u), totpEnabled: !!u.totp_enabled, requires2faSetup: require2faSetup(u) });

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
  otp: z.string().max(20).optional(),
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
    /** Count a failed attempt (wrong password or wrong 2FA code) with progressive lockout. */
    const registerFailure = async (motivo: string) => {
      const attempts = user.failed_attempts + 1;
      // Progressive lockout: 15 min at 5 failures, doubling for every 5 more (max 24 h).
      const lockMins = attempts >= MAX_ATTEMPTS ? Math.min(15 * 2 ** Math.floor((attempts - MAX_ATTEMPTS) / MAX_ATTEMPTS), 1440) : 0;
      const locks = attempts % MAX_ATTEMPTS === 0 ? lockMins : 0;
      await pool.query(`UPDATE usuarios SET failed_attempts = $2, locked_until = CASE WHEN $3::int > 0 THEN now() + make_interval(mins => $3::int) ELSE locked_until END WHERE id = $1`,
        [user.id, attempts, locks]);
      await audit(user.username, motivo, { intentos: attempts });
      failedFromIp(req.ip, user.username);
      if (locks) alert('cuenta_bloqueada', `La cuenta ${user.username} quedó bloqueada ${locks} min tras ${attempts} intentos fallidos`, { usuario: user.username, ip: req.ip });
    };
    if (!(await verifyPassword(password, user.password_hash))) {
      await registerFailure('login_fallido');
      return generic();
    }
    // Two-step verification: password alone is not enough.
    if (user.totp_enabled && user.totp_secret_enc) {
      const otp = (parsed.data.otp || '').trim();
      if (!otp) return reply.code(401).send({ error: 'Ingrese el código de verificación', requires2fa: true });
      let ok = false;
      if (/^\d{6}$/.test(otp)) {
        const step = verifyTotp(openSecret(user.totp_secret_enc), otp);
        if (step != null && (user.totp_last_step == null || step > Number(user.totp_last_step))) {
          await pool.query('UPDATE usuarios SET totp_last_step = $2 WHERE id = $1', [user.id, step]);
          ok = true;
        }
      } else {
        // One-time recovery code.
        const h = hashRecovery(otp);
        const { rowCount } = await pool.query(
          `UPDATE usuarios SET totp_recovery = totp_recovery - $2 WHERE id = $1 AND totp_recovery ? $2`, [user.id, h]);
        if (rowCount) { ok = true; await audit(user.username, '2fa_codigo_recuperacion_usado'); }
      }
      if (!ok) {
        await registerFailure('2fa_fallido');
        alert('codigo_2fa_fallido', `Código de verificación incorrecto para ${user.username}`, { usuario: user.username, ip: req.ip });
        return reply.code(401).send({ error: 'Código de verificación incorrecto', requires2fa: true });
      }
    }
    await pool.query('UPDATE usuarios SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [user.id]);
    if (needsRehash(user.password_hash)) await pool.query('UPDATE usuarios SET password_hash = $2 WHERE id = $1', [user.id, await hashPassword(password)]);
    if (isAdmin(user)) {
      // Alert when an administrator signs in from a device never seen before for that account.
      const dev = deviceId || deviceLabel || '';
      const { rows: seen } = await pool.query(
        `SELECT 1 FROM sesiones WHERE usuario_id = $1 AND coalesce(device_id, device_label, '') = $2 LIMIT 1`, [user.id, dev]);
      const { rows: any } = await pool.query('SELECT 1 FROM sesiones WHERE usuario_id = $1 LIMIT 1', [user.id]);
      if (!seen.length && any.length) alert('admin_nuevo_dispositivo', `${user.username} ingresó desde un dispositivo nuevo: ${deviceLabel || 'desconocido'}`, { usuario: user.username, ip: req.ip, key: `${user.id}:${dev}` });
    }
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
      alert('token_reutilizado', `Se reutilizó un token de sesión ya renovado (usuario id ${s.usuario_id}). La sesión fue cerrada por seguridad.`, { ip: req.ip, key: String(s.id) });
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

  // ----- Two-step verification (TOTP) for the signed-in administrator -----
  app.get('/api/auth/2fa/status', { preHandler: authenticate }, async req => ({
    enabled: !!req.user.totp_enabled,
    pendingSetup: !req.user.totp_enabled && !!req.user.totp_secret_enc,
    recoveryLeft: Array.isArray(req.user.totp_recovery) ? req.user.totp_recovery.length : 0,
    required: require2faSetup(req.user),
  }));

  app.post('/api/auth/2fa/setup', { preHandler: [authenticate, requireAdmin] }, async (req, reply) => {
    if (req.user.totp_enabled) return reply.code(400).send({ error: 'La verificación en dos pasos ya está activa' });
    const secret = generateSecret();
    await pool.query('UPDATE usuarios SET totp_secret_enc = $2, totp_last_step = NULL WHERE id = $1', [req.user.id, sealSecret(secret)]);
    await audit(req.user.username, '2fa_configuracion_iniciada');
    return { secret, otpauthUrl: otpauthUrl(secret, req.user.username) };
  });

  app.post('/api/auth/2fa/enable', { preHandler: [authenticate, requireAdmin], config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const code = String((req.body as { code?: string })?.code || '');
    if (req.user.totp_enabled) return reply.code(400).send({ error: 'La verificación en dos pasos ya está activa' });
    if (!req.user.totp_secret_enc) return reply.code(400).send({ error: 'Primero inicie la configuración' });
    const step = verifyTotp(openSecret(req.user.totp_secret_enc), code);
    if (step == null) return reply.code(400).send({ error: 'Código incorrecto. Verifique la hora del celular e intente de nuevo.' });
    const { codes, hashes } = generateRecoveryCodes();
    await pool.query('UPDATE usuarios SET totp_enabled = TRUE, totp_last_step = $2, totp_recovery = $3 WHERE id = $1', [req.user.id, step, JSON.stringify(hashes)]);
    await audit(req.user.username, '2fa_activada');
    return { enabled: true, recoveryCodes: codes };
  });

  app.post('/api/auth/2fa/disable', { preHandler: [authenticate, requireAdmin], config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = (req.body || {}) as { password?: string; code?: string };
    if (!req.user.totp_enabled || !req.user.totp_secret_enc) return reply.code(400).send({ error: 'La verificación en dos pasos no está activa' });
    if (!b.password || !(await verifyPassword(b.password, req.user.password_hash))) return reply.code(400).send({ error: 'Contraseña incorrecta' });
    if (verifyTotp(openSecret(req.user.totp_secret_enc), String(b.code || '')) == null) return reply.code(400).send({ error: 'Código de verificación incorrecto' });
    await pool.query(`UPDATE usuarios SET totp_enabled = FALSE, totp_secret_enc = NULL, totp_recovery = '[]', totp_last_step = NULL WHERE id = $1`, [req.user.id]);
    await audit(req.user.username, '2fa_desactivada');
    alert('2fa_desactivado', `${req.user.username} desactivó su verificación en dos pasos`, { usuario: req.user.username, ip: req.ip });
    return { enabled: false };
  });

  /** Administrator resets another user's 2FA (lost phone). */
  app.post('/api/users/:id/2fa/reset', { preHandler: [authenticate, requireAdmin] }, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id)) return reply.code(400).send({ error: 'Id inválido' });
    const { rows } = await pool.query(`UPDATE usuarios SET totp_enabled = FALSE, totp_secret_enc = NULL, totp_recovery = '[]', totp_last_step = NULL WHERE id = $1 RETURNING username`, [id]);
    if (!rows[0]) return reply.code(404).send({ error: 'Usuario no encontrado' });
    await audit(req.user.username, '2fa_restablecida', { usuario: rows[0].username });
    alert('2fa_desactivado', `${req.user.username} restableció la verificación en dos pasos de ${rows[0].username}`, { usuario: req.user.username, ip: req.ip, key: `reset:${id}` });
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
