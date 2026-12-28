/**
 * Security alerts (proforma §7: A.8.15–A.8.16 monitoring, OWASP A09):
 * suspicious events are written to the immutable audit_log, shown in the SOC "Log Auditoría"
 * (collection auditLog) and pushed to the administrators. The same event key is alerted at most
 * once every 10 minutes so an attack cannot flood the administrators.
 */
import { pool, tx, audit } from './db.ts';
import { mutateKey } from './state.ts';
import type { Json } from './state.ts';
import { publish } from './events.ts';
import { fecha, hora } from './projections.ts';
import { sendPushToUsers } from './push.ts';
import { sendWhatsApp } from './liderbot.ts';

export type AlertaTipo =
  | 'cuenta_bloqueada' | 'token_reutilizado' | 'admin_nuevo_dispositivo' | 'muchos_intentos_fallidos'
  | 'codigo_2fa_fallido' | '2fa_desactivado' | 'archivo_rechazado' | 'acceso_denegado_repetido';

const TITULOS: Record<AlertaTipo, string> = {
  cuenta_bloqueada: 'Cuenta bloqueada por intentos fallidos',
  token_reutilizado: 'Posible robo de sesión (token reutilizado)',
  admin_nuevo_dispositivo: 'Administrador ingresó desde un dispositivo nuevo',
  muchos_intentos_fallidos: 'Muchos intentos de ingreso fallidos',
  codigo_2fa_fallido: 'Código de verificación en dos pasos incorrecto',
  '2fa_desactivado': 'Verificación en dos pasos desactivada',
  archivo_rechazado: 'Archivo o imagen rechazada por formato no permitido',
  acceso_denegado_repetido: 'Intentos repetidos de acceso sin permiso',
};

const lastSent = new Map<string, number>();
const THROTTLE_MS = 10 * 60 * 1000;

export async function securityAlert(tipo: AlertaTipo, detalle: string, opts: { usuario?: string | null; ip?: string; key?: string } = {}) {
  const k = `${tipo}:${opts.key ?? opts.usuario ?? ''}`;
  await audit(opts.usuario ?? null, `alerta_seguridad:${tipo}`, { detalle, ip: opts.ip });
  const now = Date.now();
  if ((lastSent.get(k) || 0) > now - THROTTLE_MS) return;
  lastSent.set(k, now);
  if (lastSent.size > 5000) for (const [key, t] of lastSent) if (t < now - THROTTLE_MS) lastSent.delete(key);
  const d = new Date();
  const titulo = TITULOS[tipo];
  try {
    const touched = await tx(c => mutateKey(c, 'auditLog', (list: Json[]) => [{
      id: Date.now(), fecha: fecha(d), horaInicio: hora(d), horaFin: '—', tipo: 'Seguridad',
      error: `${titulo}: ${detalle}${opts.ip ? ` (IP ${opts.ip})` : ''}`, resueltoPor: '—', estado: 'Pendiente',
    }, ...(Array.isArray(list) ? list : [])].slice(0, 2000)));
    publish({ type: 'state', ...touched });
  } catch { /* the audit_log entry above is the source of truth */ }
  try {
    const { rows } = await pool.query(`SELECT id FROM usuarios WHERE activo AND tipo = 'liderman' AND perfil = 'Administrador'`);
    await sendPushToUsers(rows.map(r => r.id), { title: `Seguridad: ${titulo}`, body: detalle.slice(0, 180), url: './', tag: `seg-${k}` });
  } catch { /* push optional */ }
  try {
    const { rows } = await pool.query(`SELECT value FROM soc_state WHERE key = 'liderbot'`);
    const numero = rows[0]?.value?.numeroAdmin;
    if (numero) await sendWhatsApp(numero, `App Liderman — alerta de seguridad: ${titulo}. ${detalle}`);
  } catch { /* WhatsApp optional */ }
}
