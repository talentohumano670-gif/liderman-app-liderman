/** Two-step verification (TOTP) for administrators + security alerts. DB: liderman_test4 (wiped). */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL_2FA || 'postgres://liderman:liderman@localhost:5432/liderman_test4';
process.env.JWT_SECRET = 'test-secret-2fa-test-secret-2fa-0123';
process.env.ADMIN_PASSWORD = 'AdminTest123';
process.env.SEED_DEMO = 'true';
process.env.DEMO_PASSWORD = 'Demo12345';
process.env.LOG_LEVEL = 'silent';
process.env.LOGIN_RATE_LIMIT = '1000';

const { pool } = await import('../src/db.ts');
const { migrate } = await import('../src/migrate.ts');
const { buildApp } = await import('../src/index.ts');
const { totp, STEP } = await import('../src/totp.ts');

let app: Awaited<ReturnType<typeof buildApp>>;
let adminToken = '';
let secret = '';
let recovery: string[] = [];

async function call(method: string, url: string, token?: string, body?: unknown) {
  const r = await app.inject({ method: method as 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(body !== undefined ? { payload: body as object } : {}) });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}
const login = (otp?: string, password = 'AdminTest123') => call('POST', '/api/auth/login', undefined, { username: 'admin', password, ...(otp !== undefined ? { otp } : {}), deviceId: 'pc-1', deviceLabel: 'PC prueba' });
const alerts = async (tipo: string) => (await pool.query(`SELECT count(*)::int n FROM audit_log WHERE accion = $1`, [`alerta_seguridad:${tipo}`])).rows[0].n;
const waitAlerts = () => new Promise(r => setTimeout(r, 300));

before(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate();
  app = await buildApp();
  adminToken = (await login()).body.token;
});
after(async () => { await app.close(); await pool.end(); });

test('setup + enable returns 8 recovery codes; wrong code is rejected', async () => {
  assert.equal((await call('GET', '/api/auth/2fa/status', adminToken)).body.enabled, false);
  const s = await call('POST', '/api/auth/2fa/setup', adminToken, {});
  assert.equal(s.status, 200);
  secret = s.body.secret;
  assert.match(s.body.otpauthUrl, /^otpauth:\/\/totp\/App%20Liderman%3Aadmin\?secret=/);
  assert.equal((await call('POST', '/api/auth/2fa/enable', adminToken, { code: '000000' })).status, 400);
  const e = await call('POST', '/api/auth/2fa/enable', adminToken, { code: totp(secret) });
  assert.equal(e.status, 200);
  recovery = e.body.recoveryCodes;
  assert.equal(recovery.length, 8);
  const { rows } = await pool.query(`SELECT totp_secret_enc, totp_recovery FROM usuarios WHERE username = 'admin'`);
  assert.ok(!rows[0].totp_secret_enc.includes(secret), 'secret must be encrypted at rest');
  assert.ok(!JSON.stringify(rows[0].totp_recovery).includes(recovery[0]), 'recovery codes stored hashed');
});

test('only administrators can set up 2FA', async () => {
  const agent = (await call('POST', '/api/auth/login', undefined, { username: 'lcardenas', password: 'Demo12345' })).body.token;
  assert.equal((await call('POST', '/api/auth/2fa/setup', agent, {})).status, 403);
});

test('login requires the code; the same code cannot be reused', async () => {
  const noCode = await login();
  assert.equal(noCode.status, 401);
  assert.equal(noCode.body.requires2fa, true);
  assert.equal(noCode.body.token, undefined);
  // The step used to enable is spent: a fresh login must use a later step's code.
  const next = totp(secret, Date.now() + STEP * 1000);
  const ok = await login(next);
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  const reuse = await login(next);
  assert.equal(reuse.status, 401, 'same code twice is rejected');
});

test('wrong code counts toward lockout and raises an alert', async () => {
  await pool.query(`UPDATE usuarios SET failed_attempts = 0, locked_until = NULL WHERE username = 'admin'`);
  const before2fa = await alerts('codigo_2fa_fallido');
  const r = await login('123456');
  assert.equal(r.status, 401);
  assert.equal(r.body.requires2fa, true);
  await waitAlerts();
  assert.ok((await alerts('codigo_2fa_fallido')) > before2fa);
  for (let i = 0; i < 4; i++) await login('123456');
  assert.equal((await login(recovery[7])).status, 423, 'account locked after 5 failures');
  await waitAlerts();
  assert.ok((await alerts('cuenta_bloqueada')) >= 1);
  await pool.query(`UPDATE usuarios SET failed_attempts = 0, locked_until = NULL WHERE username = 'admin'`);
});

test('a recovery code works only once', async () => {
  const r1 = await login(recovery[0]);
  assert.equal(r1.status, 200);
  adminToken = r1.body.token;
  assert.equal((await login(recovery[0])).status, 401);
  assert.equal((await call('GET', '/api/auth/2fa/status', adminToken)).body.recoveryLeft, 7);
});

test('new device for an administrator raises an alert', async () => {
  const n = await alerts('admin_nuevo_dispositivo');
  const r = await call('POST', '/api/auth/login', undefined, { username: 'admin', password: 'AdminTest123', otp: recovery[1], deviceId: 'celular-x', deviceLabel: 'Celular nuevo' });
  assert.equal(r.status, 200);
  await waitAlerts();
  assert.ok((await alerts('admin_nuevo_dispositivo')) > n);
});

test('repeated failures from one IP and repeated forbidden calls raise alerts', async () => {
  for (let i = 0; i < 10; i++) await call('POST', '/api/auth/login', undefined, { username: 'nadie', password: 'x' });
  for (let i = 0; i < 10; i++) await call('POST', '/api/auth/login', undefined, { username: 'crivas', password: 'mala' });
  const agent = (await call('POST', '/api/auth/login', undefined, { username: 'wsantos', password: 'Demo12345' })).body.token;
  for (let i = 0; i < 5; i++) await call('GET', '/api/sessions', agent);
  await waitAlerts();
  assert.ok((await alerts('muchos_intentos_fallidos')) >= 1);
  assert.ok((await alerts('acceso_denegado_repetido')) >= 1);
  const log = (await call('GET', '/api/state/auditLog', adminToken)).body.value;
  assert.ok(log.some((e: { tipo?: string }) => e.tipo === 'Seguridad'), 'alerts shown in the SOC Log Auditoría');
});

test('disable requires password and code; admin can reset another user', async () => {
  assert.equal((await call('POST', '/api/auth/2fa/disable', adminToken, { password: 'mala', code: totp(secret) })).status, 400);
  assert.equal((await call('POST', '/api/auth/2fa/disable', adminToken, { password: 'AdminTest123', code: '000000' })).status, 400);
  const d = await call('POST', '/api/auth/2fa/disable', adminToken, { password: 'AdminTest123', code: totp(secret) });
  assert.equal(d.status, 200);
  await waitAlerts();
  assert.ok((await alerts('2fa_desactivado')) >= 1);
  assert.equal((await login()).status, 200, 'password alone works again');
  const { rows } = await pool.query(`SELECT id FROM usuarios WHERE username = 'abravo'`);
  assert.equal((await call('POST', `/api/users/${rows[0].id}/2fa/reset`, adminToken, {})).status, 200);
});

test('REQUIRE_ADMIN_2FA flags administrators without 2FA', async () => {
  process.env.REQUIRE_ADMIN_2FA = 'true';
  const r = await login();
  assert.equal(r.body.user.requires2faSetup, true);
  process.env.REQUIRE_ADMIN_2FA = 'false';
});
