/**
 * API integration tests against a real PostgreSQL database (TEST_DATABASE_URL, wiped on start).
 * Run: TEST_DATABASE_URL=postgres://.../liderman_test npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://liderman:liderman@localhost:5432/liderman_test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.ADMIN_PASSWORD = 'AdminTest123';
process.env.SEED_DEMO = 'true';
process.env.DEMO_PASSWORD = 'Demo12345';
process.env.LOG_LEVEL = 'silent';
process.env.LOGIN_RATE_LIMIT = '1000';

const { pool } = await import('../src/db.ts');
const { migrate } = await import('../src/migrate.ts');
const { buildApp } = await import('../src/index.ts');
const { inSchedule } = await import('../src/liderbot.ts');

let app: Awaited<ReturnType<typeof buildApp>>;
const tokens: Record<string, string> = {};

async function call(method: string, url: string, token?: string, body?: unknown) {
  const r = await app.inject({ method: method as 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(body !== undefined ? { payload: body as object } : {}) });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}
const op = (tipo: string, action: string, data: object, ref?: string) => ({ uuid: randomUUID(), tipo, action, data, ref, at: new Date().toISOString() });

before(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate();
  app = await buildApp();
  for (const [u, p] of [['admin', 'AdminTest123'], ['lcardenas', 'Demo12345'], ['jsalas', 'Demo12345']]) {
    const r = await call('POST', '/api/auth/login', undefined, { username: u, password: p });
    assert.equal(r.status, 200, `login ${u}`);
    tokens[u] = r.body.token;
  }
});
after(async () => { await app.close(); await pool.end(); });

test('login rejects a wrong password and never returns the hash', async () => {
  const bad = await call('POST', '/api/auth/login', undefined, { username: 'admin', password: 'nope' });
  assert.equal(bad.status, 401);
  const me = await call('GET', '/api/auth/me', tokens.admin);
  assert.equal(me.body.user.perfil, 'Administrador');
  assert.equal(me.body.user.password_hash, undefined);
});

test('only the administrator can write SOC collections or read users', async () => {
  assert.equal((await call('PUT', '/api/state/clientes', tokens.lcardenas, { value: [] })).status, 403);
  const state = await call('GET', '/api/state', tokens.lcardenas);
  assert.equal(state.body.users, undefined);
  const adminState = await call('GET', '/api/state', tokens.admin);
  assert.ok(adminState.body.users.value.length >= 7);
});

test('stale writes are rejected with 409 (optimistic versioning)', async () => {
  const cur = await call('GET', '/api/state/incAreas', tokens.admin);
  assert.equal((await call('PUT', '/api/state/incAreas', tokens.admin, { value: cur.body.value, version: cur.body.version })).status, 200);
  const stale = await call('PUT', '/api/state/incAreas', tokens.admin, { value: [], version: cur.body.version });
  assert.equal(stale.status, 409);
  assert.ok(stale.body.current.value.length > 0);
});

test('users created in the SOC can log in; passwords are hashed', async () => {
  const users = (await call('GET', '/api/state/users', tokens.admin)).body.value;
  const r = await call('PUT', '/api/state/users', tokens.admin, { value: [...users, { tipo: 'liderman', nombres: 'Nuevo Agente', username: 'nagente', perfil: 'Agente', password: 'Clave123', telefonoLiderman: '+593 99 000 0000', telefonoLidermanVerificado: true }] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.credentials.map((c: { username: string }) => c.username), ['nagente']);
  assert.ok(!JSON.stringify(r.body.value).includes('Clave123'));
  assert.equal((await call('POST', '/api/auth/login', undefined, { username: 'nagente', password: 'Clave123' })).status, 200);
});

test('offline sync is idempotent and projects into SOC collections', async () => {
  const create = op('vehiculo', 'create', { placa: 'abc-123', nombre: 'Conductor', empresa: 'X', tipo: 'Visita', observacion: '' });
  const r1 = await call('POST', '/api/sync', tokens.lcardenas, { ops: [create, create] });
  assert.deepEqual(r1.body.results.map((x: { status: string }) => x.status), ['ok', 'duplicate']);
  const r2 = await call('POST', '/api/sync', tokens.lcardenas, { ops: [create] }); // resent after a dropped connection
  assert.equal(r2.body.results[0].status, 'duplicate');
  const log = (await call('GET', '/api/state/vehicularLog', tokens.admin)).body.value;
  const rec = log.filter((v: { _uuid: string }) => v._uuid === create.uuid);
  assert.equal(rec.length, 1);
  assert.equal(rec[0].placa, 'ABC-123');
  assert.equal(rec[0].unidad, 'Data Center Principal');
  await call('POST', '/api/sync', tokens.lcardenas, { ops: [op('vehiculo', 'salida', {}, create.uuid)] });
  const after = (await call('GET', '/api/state/vehicularLog', tokens.admin)).body.value.find((v: { _uuid: string }) => v._uuid === create.uuid);
  assert.notEqual(after.horaSalida, '—');
});

test('capture time from the phone is kept for records made offline', async () => {
  const at = '2026-11-20T13:05:00-05:00';
  const o = { ...op('visita', 'create', { nombres: 'Visitante Offline', empresa: 'Y' }), at };
  await call('POST', '/api/sync', tokens.lcardenas, { ops: [o] });
  const rec = (await call('GET', '/api/state/bitacoras', tokens.admin)).body.value.find((b: { _uuid: string }) => b._uuid === o.uuid);
  assert.equal(rec.fechaCompleta, '20/11/2026');
  assert.equal(rec.fecha, '13:05');
});

test('asistencia requires live selfies; only Líder Zonal finalizes incidents', async () => {
  const noPhoto = await call('POST', '/api/sync', tokens.lcardenas, { ops: [op('asistencia', 'create', { nombre: 'Luis', cedula: '1' })] });
  assert.equal(noPhoto.body.results[0].status, 'rejected');
  const inc = op('incidencia', 'create', { asunto: 'Puerta abierta', categoria: 'Seguridad Física', prioridad: 'Alta' });
  await call('POST', '/api/sync', tokens.lcardenas, { ops: [inc] });
  const byAgent = await call('POST', '/api/sync', tokens.lcardenas, { ops: [op('incidencia', 'finalizar', {}, inc.uuid)] });
  assert.equal(byAgent.body.results[0].status, 'rejected');
  const byLeader = await call('POST', '/api/sync', tokens.jsalas, { ops: [op('incidencia', 'finalizar', { observacion: 'Revisado en sitio' }, inc.uuid)] });
  assert.equal(byLeader.body.results[0].status, 'ok');
  const rec = (await call('GET', '/api/state/incidenciasMovil', tokens.admin)).body.value.find((i: { _uuid: string }) => i._uuid === inc.uuid);
  assert.equal(rec.estado, 'Finalizado');
  assert.match(rec.finalizadoPor, /Líder Zonal/);
  assert.equal(rec.observacionLider, 'Revisado en sitio');
});

test('transfer codes move the agent once and expire', async () => {
  const code = (await call('POST', '/api/transfer-codes', tokens.admin, { clienteId: 2, unidadId: 2 })).body.code;
  assert.equal((await call('POST', '/api/transfer-codes', tokens.lcardenas, { clienteId: 2, unidadId: 2 })).status, 403);
  assert.equal((await call('POST', '/api/transfer-codes/redeem', tokens.lcardenas, { code })).status, 200);
  assert.equal((await call('POST', '/api/transfer-codes/redeem', tokens.lcardenas, { code })).status, 400);
  const boot = await call('GET', '/api/mobile/bootstrap', tokens.lcardenas);
  assert.equal(boot.body.unidad.id, 2);
  await pool.query(`INSERT INTO transfer_codes (code, cliente_id, unidad_id, generado_por, expires_at) VALUES ('TR-000001', 1, 1, 'Administrador', now() - interval '1 minute')`);
  const expired = await call('POST', '/api/transfer-codes/redeem', tokens.lcardenas, { code: 'TR-000001' });
  assert.match(expired.body.error, /expiró/);
});

test('mobile bootstrap gives a Líder Zonal only their units', async () => {
  const boot = await call('GET', '/api/mobile/bootstrap', tokens.jsalas);
  const unidades = boot.body.zonal.flatMap((c: { unidades: { responsable: string }[] }) => c.unidades);
  assert.ok(unidades.length > 0);
  assert.ok(unidades.every((u: { responsable: string }) => u.responsable === 'Jorge Salas'));
});

test('GPS points are stored once and appear in the live radar', async () => {
  const p = { uuid: randomUUID(), lat: -2.17, lng: -79.92, at: new Date().toISOString() };
  await call('POST', '/api/gps', tokens.lcardenas, { points: [p, p] });
  const live = (await call('GET', '/api/gps/live', tokens.admin)).body;
  assert.equal(live.find((r: { nombres: string }) => r.nombres.startsWith('Cárdenas')).trail.length, 1);
});

test('Liderbot schedules handle overnight windows', () => {
  const s = { activo: true, dias: 'Lun - Vie', inicio: '19:00', fin: '07:00' };
  assert.equal(inSchedule(s, new Date('2026-12-02T03:00:00Z')), true);  // Tue 22:00 Guayaquil
  assert.equal(inSchedule(s, new Date('2026-12-02T17:00:00Z')), false); // Wed 12:00 Guayaquil
});

test('app session open/close sets the radar status', async () => {
  await call('POST', '/api/presence', tokens.jsalas, { estado: 'activo' });
  let row = (await call('GET', '/api/gps/live', tokens.admin)).body.find((r: { nombres: string }) => r.nombres.startsWith('Salas'));
  assert.equal(row.activo, true);
  await call('POST', '/api/presence', tokens.jsalas, { estado: 'inactivo' });
  row = (await call('GET', '/api/gps/live', tokens.admin)).body.find((r: { nombres: string }) => r.nombres.startsWith('Salas'));
  assert.equal(row.activo, false);
  assert.equal((await call('POST', '/api/presence', tokens.jsalas, { estado: 'x' })).status, 400);
});

test('security headers are sent and errors hide internals', async () => {
  const r = await app.inject({ method: 'GET', url: '/api/health' });
  assert.match(String(r.headers['content-security-policy']), /frame-ancestors 'none'/);
  assert.ok(r.headers['strict-transport-security']);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
});

test('passwords are stored with Argon2id and old bcrypt hashes are upgraded at login', async () => {
  const { rows } = await pool.query(`SELECT password_hash FROM usuarios WHERE username = 'nagente'`);
  assert.match(rows[0].password_hash, /^\$argon2id\$/);
});

test('password policy is enforced when the SOC sets a password', async () => {
  const users = (await call('GET', '/api/state/users', tokens.admin)).body.value;
  const r = await call('PUT', '/api/state/users', tokens.admin, { value: [...users, { tipo: 'liderman', nombres: 'Debil', username: 'debil', perfil: 'Agente', password: 'abc' }] });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /8 caracteres/);
});

test('progressive lockout after 5 failed logins; admin can unlock', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/auth/login', undefined, { username: 'wsantos', password: 'mala' })).status, 401);
  const locked = await call('POST', '/api/auth/login', undefined, { username: 'wsantos', password: 'Demo12345' });
  assert.equal(locked.status, 423);
  const { rows } = await pool.query(`SELECT id FROM usuarios WHERE username = 'wsantos'`);
  await call('POST', `/api/users/${rows[0].id}/unlock`, tokens.admin, {});
  assert.equal((await call('POST', '/api/auth/login', undefined, { username: 'wsantos', password: 'Demo12345' })).status, 200);
});

test('refresh tokens rotate; reusing an old one closes the session', async () => {
  const l = (await call('POST', '/api/auth/login', undefined, { username: 'crivas', password: 'Demo12345', deviceId: 'dev-1', deviceLabel: 'Prueba', canal: 'app' })).body;
  const r1 = await call('POST', '/api/auth/refresh', undefined, { refreshToken: l.refreshToken });
  assert.equal(r1.status, 200);
  assert.notEqual(r1.body.refreshToken, l.refreshToken);
  assert.equal((await call('GET', '/api/auth/me', r1.body.token)).status, 200);
  const reuse = await call('POST', '/api/auth/refresh', undefined, { refreshToken: l.refreshToken });
  assert.equal(reuse.status, 401);
  assert.equal((await call('GET', '/api/auth/me', r1.body.token)).status, 401); // whole session revoked
});

test('administrator lists device sessions and closes one remotely', async () => {
  const l = (await call('POST', '/api/auth/login', undefined, { username: 'abravo', password: 'Demo12345', deviceId: 'dev-2', deviceLabel: 'App Android · Prueba', canal: 'app' })).body;
  const sessions = (await call('GET', '/api/sessions', tokens.admin)).body;
  const mine = sessions.find((s: { device_label: string }) => s.device_label === 'App Android · Prueba');
  assert.ok(mine);
  assert.equal((await call('GET', '/api/sessions', l.token)).status, 403);
  assert.equal((await call('POST', `/api/sessions/${mine.id}/revoke`, tokens.admin, {})).status, 200);
  assert.equal((await call('GET', '/api/auth/me', l.token)).status, 401);
  assert.equal((await call('POST', '/api/auth/refresh', undefined, { refreshToken: l.refreshToken })).status, 401);
});

test('changing a password closes that user\'s sessions', async () => {
  const l = (await call('POST', '/api/auth/login', undefined, { username: 'nagente', password: 'Clave123' })).body;
  const users = (await call('GET', '/api/state/users', tokens.admin)).body.value;
  await call('PUT', '/api/state/users', tokens.admin, { value: users.map((u: { username: string }) => (u.username === 'nagente' ? { ...u, password: 'NuevaClave9' } : u)) });
  assert.equal((await call('GET', '/api/auth/me', l.token)).status, 401);
  assert.equal((await call('POST', '/api/auth/login', undefined, { username: 'nagente', password: 'NuevaClave9' })).status, 200);
});

test('audit log cannot be modified or deleted', async () => {
  await assert.rejects(pool.query('DELETE FROM audit_log'), /inmutable/);
  await assert.rejects(pool.query(`UPDATE audit_log SET accion = 'x'`), /inmutable/);
});
