/**
 * Field features: geocerca on rondas / visitas zonales and Web Push subscriptions.
 * Run: TEST_DATABASE_URL=postgres://.../liderman_test3 npx tsx --test test/field.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://liderman:liderman@localhost:5432/liderman_test3';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.ADMIN_PASSWORD = 'AdminTest123';
process.env.SEED_DEMO = 'true';
process.env.DEMO_PASSWORD = 'Demo12345';
process.env.LOG_LEVEL = 'silent';
process.env.GEOCERCA_METROS = '80';

const { pool } = await import('../src/db.ts');
const { migrate } = await import('../src/migrate.ts');
const { buildApp } = await import('../src/index.ts');
const push = await import('../src/push.ts');
const { haversine, geocerca } = await import('../src/projections.ts');

// Tables owned by this feature (also added to schema.sql at integration).
const FIELD_SCHEMA = `
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id SERIAL PRIMARY KEY, usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  endpoint TEXT UNIQUE NOT NULL, keys JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS server_secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL);`;

let app: Awaited<ReturnType<typeof buildApp>>;
const tokens: Record<string, string> = {};
const sent: { endpoint: string; body: string }[] = [];

async function call(method: string, url: string, token?: string, body?: unknown) {
  const r = await app.inject({ method: method as 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(body !== undefined ? { payload: body as object } : {}) });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}
const op = (tipo: string, action: string, data: object) => ({ uuid: randomUUID(), tipo, action, data, at: new Date().toISOString() });
const rondaRec = async (uuid: string) => (await call('GET', '/api/state/rondas', tokens.admin)).body.value.find((r: { _uuid: string }) => r._uuid === uuid);

before(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate();
  await pool.query(FIELD_SCHEMA);
  app = await buildApp();
  if (!app.hasRoute({ method: 'GET', url: '/api/push/key' })) await app.register(push.pushRoutes);
  for (const [u, p] of [['admin', 'AdminTest123'], ['lcardenas', 'Demo12345'], ['jsalas', 'Demo12345']]) {
    tokens[u] = (await call('POST', '/api/auth/login', undefined, { username: u, password: p })).body.token;
  }
  // Punto de ronda on unidad 1 (Data Center Principal) where lcardenas is assigned.
  const cur = await call('GET', '/api/state/clientes', tokens.admin);
  const clientes = cur.body.value;
  clientes[0].unidades[0].puntosRonda = [{ id: 501, nombre: 'Garita Norte', lat: '-2.1712', lng: '-79.9220', horario: '08:00', tipo: 'Obligatorio' }];
  assert.equal((await call('PUT', '/api/state/clientes', tokens.admin, { value: clientes, version: cur.body.version })).status, 200);
  push.transport.send = async (sub: { endpoint: string }, body: string) => {
    if (sub.endpoint.includes('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    sent.push({ endpoint: sub.endpoint, body });
    return { statusCode: 201, body: '', headers: {} };
  };
});
after(async () => { await app.close(); await pool.end(); });

test('haversine and geocerca helper', () => {
  const d = haversine({ lat: -2.1712, lng: -79.9220 }, { lat: -2.1712, lng: -79.9211 });
  assert.ok(d > 95 && d < 105, `~100 m, got ${d}`);
  assert.equal(geocerca({ lat: null }, { lat: '-2', lng: '-79' }, 80).geocerca, 'Sin GPS');
  assert.equal(geocerca({ lat: -2, lng: -79 }, { lat: '', lng: '' }, 80).geocerca, 'Sin GPS');
});

test('ronda inside the geocerca is validated', async () => {
  const o = op('ronda', 'create', { puntoId: 501, puntoNombre: 'Garita Norte', lat: -2.17125, lng: -79.92205, horario: '08:00' });
  assert.equal((await call('POST', '/api/sync', tokens.lcardenas, { ops: [o] })).body.results[0].status, 'ok');
  const r = await rondaRec(o.uuid);
  assert.equal(r.geocerca, 'Validada');
  assert.ok(r.distanciaMetros < 10);
  assert.equal(r.estado, 'FINALIZADA');
});

test('ronda outside the geocerca is recorded (not rejected) and flagged', async () => {
  const o = op('ronda', 'create', { puntoId: 501, puntoNombre: 'Garita Norte', lat: -2.1700, lng: -79.9220, horario: '08:00' });
  assert.equal((await call('POST', '/api/sync', tokens.lcardenas, { ops: [o] })).body.results[0].status, 'ok');
  const r = await rondaRec(o.uuid);
  assert.equal(r.geocerca, 'Fuera de geocerca');
  assert.ok(r.distanciaMetros > 100);
  assert.equal(r.estado, 'FUERA DE GEOCERCA');
  const chk = (await call('GET', '/api/state/checkIn', tokens.admin)).body.value.find((x: { _uuid: string }) => x._uuid === o.uuid);
  assert.equal(chk.geocerca, 'Fuera de geocerca');
});

test('ronda without GPS is recorded as "Sin GPS"', async () => {
  const o = op('ronda', 'create', { puntoId: 501, puntoNombre: 'Garita Norte', lat: null, lng: null, horario: '08:00' });
  await call('POST', '/api/sync', tokens.lcardenas, { ops: [o] });
  assert.equal((await rondaRec(o.uuid)).geocerca, 'Sin GPS');
});

test('visita zonal uses 3× radius against the unit', async () => {
  const near = op('visita_zonal', 'create', { unidadId: 1, lat: -2.1712, lng: -79.9200 }); // ~220 m < 240 m
  const far = op('visita_zonal', 'create', { unidadId: 1, lat: -2.1712, lng: -79.9180 });  // ~440 m
  await call('POST', '/api/sync', tokens.jsalas, { ops: [near, far] });
  const sup = (await call('GET', '/api/state/rondasSup', tokens.admin)).body.value;
  assert.equal(sup.find((x: { _uuid: string }) => x._uuid === near.uuid).geocerca, 'Validada');
  assert.equal(sup.find((x: { _uuid: string }) => x._uuid === far.uuid).geocerca, 'Fuera de geocerca');
});

test('push: public key, subscribe, send, cleanup of expired, unsubscribe', async () => {
  const key = await call('GET', '/api/push/key');
  assert.ok(key.body.publicKey.length > 40);
  assert.equal((await call('GET', '/api/push/key')).body.publicKey, key.body.publicKey, 'key stable across calls');
  const sub = (endpoint: string) => ({ subscription: { endpoint, keys: { p256dh: 'BPk', auth: 'auth' } } });
  assert.equal((await call('POST', '/api/push/subscribe', undefined, sub('https://push.example/a'))).status, 401);
  assert.equal((await call('POST', '/api/push/subscribe', tokens.lcardenas, { subscription: { endpoint: 'http://x' } })).status, 400);
  await call('POST', '/api/push/subscribe', tokens.lcardenas, sub('https://push.example/agent'));
  await call('POST', '/api/push/subscribe', tokens.jsalas, sub('https://push.example/leader'));
  await call('POST', '/api/push/subscribe', tokens.jsalas, sub('https://push.example/gone'));

  assert.equal(await push.sendPushToAll({ title: 'Aviso', body: 'Simulacro' }), 2);
  assert.equal((await pool.query(`SELECT count(*)::int n FROM push_subscriptions WHERE endpoint LIKE '%gone'`)).rows[0].n, 0, 'expired endpoint removed');
  sent.length = 0;
  assert.equal(await push.sendPushToSupervision({ title: 'PÁNICO', body: 'Luis' }), 1);
  assert.deepEqual(sent.map(x => x.endpoint), ['https://push.example/leader']);

  await call('DELETE', '/api/push/subscribe', tokens.lcardenas, { endpoint: 'https://push.example/agent' });
  sent.length = 0;
  await push.sendPushToAll({ title: 'x', body: 'y' });
  assert.deepEqual(sent.map(x => x.endpoint), ['https://push.example/leader']);
});

test('newEventsPushPayloads only returns added events', () => {
  const a = { titulo: 'Simulacro', fecha: '25/08/2026', hora: '10:00', lugar: 'DC' };
  const b = { titulo: 'Capacitación', fecha: '28/08/2026', hora: '15:30', comentario: 'Obligatoria' };
  const out = push.newEventsPushPayloads([a], [b, a]);
  assert.equal(out.length, 1);
  assert.match(out[0].title, /Capacitación/);
  assert.deepEqual(push.newEventsPushPayloads(null, []), []);
});
