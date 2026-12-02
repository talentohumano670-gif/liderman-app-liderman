/**
 * Web Push (VAPID) for the mobile app: Feed de Impacto avisos and pánico/emergencia alerts.
 *
 * Keys come from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT. If missing they are generated once
 * and stored in `server_secrets` (never in soc_state, which every signed-in user can read).
 * Support: Android Chrome/Edge (browser and installed PWA), desktop browsers, iOS/iPadOS 16.4+ only when the
 * app is installed to the home screen. Not available inside the Android WebView (APK) without FCM.
 */
import type { FastifyInstance } from 'fastify';
import * as webpush from 'web-push';
import { pool } from './db.ts';
import { authenticate } from './auth.ts';
import type { Json } from './state.ts';

export interface PushPayload { title: string; body: string; url?: string; tag?: string }

let vapid: { publicKey: string; privateKey: string } | null = null;

/** Delivery function; replaceable in tests. */
export const transport = {
  send: (sub: { endpoint: string; keys: Json }, body: string) => webpush.sendNotification(sub, body, { TTL: 3600, urgency: 'high' }),
};

/** Load (or create once) the VAPID key pair and configure web-push. */
export async function initVapid() {
  if (vapid) return vapid;
  let publicKey = process.env.VAPID_PUBLIC_KEY || '';
  let privateKey = process.env.VAPID_PRIVATE_KEY || '';
  if (!publicKey || !privateKey) {
    const { rows } = await pool.query(`SELECT key, value FROM server_secrets WHERE key IN ('vapid_public', 'vapid_private')`);
    const m = Object.fromEntries(rows.map(r => [r.key, r.value]));
    if (m.vapid_public && m.vapid_private) { publicKey = m.vapid_public; privateKey = m.vapid_private; }
    else {
      const k = webpush.generateVAPIDKeys();
      publicKey = k.publicKey; privateKey = k.privateKey;
      await pool.query(`INSERT INTO server_secrets (key, value) VALUES ('vapid_public', $1), ('vapid_private', $2) ON CONFLICT (key) DO NOTHING`, [publicKey, privateKey]);
      const again = await pool.query(`SELECT key, value FROM server_secrets WHERE key IN ('vapid_public', 'vapid_private')`);
      const m2 = Object.fromEntries(again.rows.map(r => [r.key, r.value])); // another instance may have won the race
      publicKey = m2.vapid_public; privateKey = m2.vapid_private;
    }
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:soporte@liderman.com.ec', publicKey, privateKey);
  vapid = { publicKey, privateKey };
  return vapid;
}

async function sendTo(rows: { id: number; endpoint: string; keys: Json }[], payload: PushPayload) {
  await initVapid();
  const body = JSON.stringify(payload);
  let sent = 0;
  await Promise.all(rows.map(async r => {
    try {
      await transport.send({ endpoint: r.endpoint, keys: r.keys }, body);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [r.id]); // expired subscription
    }
  }));
  return sent;
}

export async function sendPushToAll(payload: PushPayload) {
  const { rows } = await pool.query('SELECT id, endpoint, keys FROM push_subscriptions');
  return sendTo(rows, payload);
}

export async function sendPushToUsers(ids: number[], payload: PushPayload) {
  if (!ids.length) return 0;
  const { rows } = await pool.query('SELECT id, endpoint, keys FROM push_subscriptions WHERE usuario_id = ANY($1::int[])', [ids]);
  return sendTo(rows, payload);
}

/** Recipients of pánico/emergencia alerts: administrators, líderes zonales, supervisores and coordinadores. */
export async function sendPushToSupervision(payload: PushPayload) {
  const { rows } = await pool.query(`SELECT id FROM usuarios WHERE activo AND tipo = 'liderman' AND perfil IN ('Administrador', 'Líder Zonal', 'Supervisor', 'Coordinador')`);
  return sendPushToUsers(rows.map(r => r.id), payload);
}

/** Events added between two versions of the `events` collection (identity: titulo + fecha + hora). */
export function newEventsPushPayloads(prev: Json, next: Json): PushPayload[] {
  const key = (e: Json) => `${e?.titulo}|${e?.fecha}|${e?.hora}`;
  const before = new Set((Array.isArray(prev) ? prev : []).map(key));
  return (Array.isArray(next) ? next : []).filter(e => e?.titulo && !before.has(key(e))).map(e => ({
    title: `Aviso: ${String(e.titulo).slice(0, 80)}`,
    body: [e.fecha && `${e.fecha}${e.hora ? ` ${e.hora}` : ''}`, e.lugar, String(e.comentario || '').slice(0, 140)].filter(Boolean).join(' · '),
    url: 'app.html', tag: `evento-${key(e)}`,
  }));
}

export async function pushRoutes(app: FastifyInstance) {
  app.get('/api/push/key', async () => ({ publicKey: (await initVapid()).publicKey }));

  app.post('/api/push/subscribe', { preHandler: authenticate }, async (req, reply) => {
    const sub = (req.body as Json)?.subscription;
    const endpoint = sub?.endpoint, keys = sub?.keys;
    if (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint) || endpoint.length > 1000 || typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') {
      return reply.code(400).send({ error: 'Suscripción inválida' });
    }
    await pool.query(`INSERT INTO push_subscriptions (usuario_id, endpoint, keys) VALUES ($1, $2, $3)
      ON CONFLICT (endpoint) DO UPDATE SET usuario_id = EXCLUDED.usuario_id, keys = EXCLUDED.keys, created_at = now()`,
      [req.user.id, endpoint, JSON.stringify({ p256dh: keys.p256dh, auth: keys.auth })]);
    return { ok: true };
  });

  app.delete('/api/push/subscribe', { preHandler: authenticate }, async req => {
    const endpoint = (req.body as Json)?.endpoint;
    await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND usuario_id = $2', [String(endpoint || ''), req.user.id]);
    return { ok: true };
  });
}
