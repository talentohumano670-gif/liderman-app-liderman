/**
 * Liderbot tests (rule-based mode and AI mode with a fake Claude client; no network).
 * Uses its own database (LIDERBOT_TEST_DATABASE_URL, default liderman_test2), wiped on start.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = process.env.LIDERBOT_TEST_DATABASE_URL || 'postgres://liderman:liderman@localhost:5432/liderman_test2';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.ADMIN_PASSWORD = 'AdminTest123!x';
process.env.SEED_DEMO = 'true';
process.env.DEMO_PASSWORD = 'Liderman2026';
process.env.LOG_LEVEL = 'silent';
delete process.env.ANTHROPIC_API_KEY;

const { pool } = await import('../src/db.ts');
const { migrate } = await import('../src/migrate.ts');
const { buildApp } = await import('../src/index.ts');
const { setAiClientForTests } = await import('../src/ai.ts');
const { handleMessage } = await import('../src/liderbot.ts');
const { getKey, putKey } = await import('../src/state.ts');

let app: Awaited<ReturnType<typeof buildApp>>;
const tokens: Record<string, string> = {};
async function call(method: string, url: string, token?: string, body?: unknown) {
  const r = await app.inject({ method: method as 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(body !== undefined ? { payload: body as object } : {}) });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
/** Fake client: returns scripted responses in order and records requests. */
function fakeClient(script: Any[]) {
  const requests: Any[] = [];
  return {
    requests,
    beta: { messages: { create: async (body: Any) => { requests.push(JSON.parse(JSON.stringify(body))); const r = script.shift(); if (r instanceof Error) throw r; return r; } } },
  };
}
const msg = (content: Any[], stop_reason: string) => ({ id: 'm', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content, stop_reason, stop_details: null, usage: { input_tokens: 1, output_tokens: 1 } });

before(async () => {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate();
  app = await buildApp();
  for (const [u, p] of [['admin', 'AdminTest123!x'], ['lcardenas', 'Liderman2026']]) {
    const r = await call('POST', '/api/auth/login', undefined, { username: u, password: p });
    assert.equal(r.status, 200, `login ${u}: ${JSON.stringify(r.body)}`);
    tokens[u] = r.body.token;
  }
});
after(async () => { setAiClientForTests(null); await app.close(); await pool.end(); });

test('without an API key: rule-based answers, recorded with canal', async () => {
  assert.deepEqual((await call('GET', '/api/liderbot/status', tokens.lcardenas)).body, { ia: false, modelo: null });
  const hola = await call('POST', '/api/liderbot/chat', tokens.lcardenas, { message: 'Hola' });
  assert.equal(hola.status, 200);
  assert.equal(hola.body.estado, 'Cerrado');
  assert.equal(hola.body.ia, false);
  const otro = await call('POST', '/api/liderbot/chat', tokens.lcardenas, { message: '¿cuánto es mi sueldo?' });
  assert.equal(otro.body.estado, 'No Atendido');
  assert.equal(otro.body.escalado, true);
  const log = (await getKey('attentionLog'))!.value;
  assert.equal(log[0].canal, 'app');
  assert.match(log[0].usuario, /Cárdenas/);
});

test('panel test endpoint is administrator-only', async () => {
  assert.equal((await call('POST', '/api/liderbot/probar', tokens.lcardenas, { message: 'hola' })).status, 403);
  assert.equal((await call('POST', '/api/liderbot/probar', tokens.admin, { message: 'hola' })).status, 200);
  assert.equal((await call('POST', '/api/liderbot/chat', undefined, { message: 'hola' })).status, 401);
});

test('AI mode: Claude calls a tool that acts on the authenticated user only', async () => {
  const fake = fakeClient([
    msg([{ type: 'tool_use', id: 't1', name: 'generar_codigo_traslado', input: { unidad_destino: 'Azotea' } }], 'tool_use'),
    msg([{ type: 'text', text: 'Tu código está listo.' }], 'end_turn'),
  ]);
  setAiClientForTests(fake);
  const r = await call('POST', '/api/liderbot/chat', tokens.lcardenas, { message: 'Necesito código para Azotea', history: [{ role: 'user', text: 'hola' }, { role: 'assistant', text: 'Hola' }] });
  assert.equal(r.body.reply, 'Tu código está listo.');
  assert.equal(r.body.ia, true);
  assert.equal(r.body.estado, 'Cerrado');
  // the tool result sent back to Claude contains the real code from the database
  const toolResult = fake.requests[1].messages.at(-1).content[0];
  assert.equal(toolResult.type, 'tool_result');
  const code = String(toolResult.content).match(/TR-\d{6}/)![0];
  const row = (await pool.query('SELECT * FROM transfer_codes WHERE code = $1', [code])).rows[0];
  assert.equal(row.generado_por, 'Liderbot');
  assert.equal(row.unidad_id, 2);
  // request shape: model, low effort, fallback, system names the user, history kept, no user-id parameters in tools
  const req = fake.requests[0];
  assert.equal(req.model, 'claude-sonnet-5-5');
  assert.equal(req.output_config.effort, 'low');
  assert.equal(req.fallbacks, 'default');
  assert.match(req.system, /Cárdenas Izquierdo Luis Augusto/);
  assert.equal(req.messages.length, 3);
  for (const t of req.tools) assert.ok(!Object.keys(t.input_schema.properties).some(k => /^(usuario|user|user_?id|usuario_?id|cedula|id)$/i.test(k)), t.name);
});

test('AI mode: only enabled capabilities are offered as tools; escalation is recorded', async () => {
  const cfg = (await getKey('liderbot'))!;
  await putKey('liderbot', { ...cfg.value, capabilities: { generarCodigos: false, cerrarSesiones: false, dialogo: true } });
  const fake = fakeClient([
    msg([{ type: 'tool_use', id: 't1', name: 'escalar_administrador', input: { motivo: 'Consulta de nómina' } }], 'tool_use'),
    msg([{ type: 'text', text: 'Te contactará el administrador.' }], 'end_turn'),
  ]);
  setAiClientForTests(fake);
  const r = await call('POST', '/api/liderbot/chat', tokens.lcardenas, { message: 'quiero hablar de mi pago' });
  assert.deepEqual(fake.requests[0].tools.map((t: Any) => t.name).sort(), ['consultar', 'escalar_administrador']);
  assert.equal(r.body.escalado, true);
  assert.equal(r.body.estado, 'No Atendido');
  assert.equal((await getKey('attentionLog'))!.value[0].motivo, 'Consulta de nómina');
  await putKey('liderbot', cfg.value);
});

test('AI failure degrades to rule-based answers marked Derivado', async () => {
  setAiClientForTests(fakeClient([new Error('boom')]));
  const r = await call('POST', '/api/liderbot/chat', tokens.lcardenas, { message: 'hola' });
  assert.equal(r.status, 200);
  assert.equal(r.body.estado, 'Derivado');
  assert.equal(r.body.ia, false);
  assert.ok(!JSON.stringify(r.body).includes('boom'));
  setAiClientForTests(null);
});

test('WhatsApp outside schedule is derived without reply; unknown number escalates', async () => {
  const cfg = (await getKey('liderbot'))!;
  await putKey('liderbot', { ...cfg.value, schedules: [{ id: 1, dias: 'Lun - Vie', inicio: '19:00', fin: '07:00', activo: true }] });
  const fuera = await handleMessage('+593990000000', 'hola', new Date('2026-12-02T17:00:00Z')); // Wed 12:00 Ecuador
  assert.equal(fuera.reply, null);
  assert.equal(fuera.estado, 'Derivado');
  const dentro = await handleMessage('+593990000000', 'hola', new Date('2026-12-02T03:00:00Z')); // Tue 22:00
  assert.equal(dentro.estado, 'No Atendido');
  assert.equal(dentro.escalado, true);
  await putKey('liderbot', cfg.value);
});
