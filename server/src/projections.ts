/**
 * Mobile → SOC projections.
 *
 * Every record captured on a phone arrives as a sync operation `{ uuid, tipo, action, data, at }`.
 * Each operation is stored raw in `registros` (idempotent by uuid+action) and projected into the SOC
 * collection the Biblioteca Digital / Command Center read, using the SOC's own field names.
 * `at` is the capture time on the device, so records made offline keep their real date and time.
 */
import type pg from 'pg';
import { z } from 'zod';
import { mutateKey, getKey } from './state.ts';
import type { Json } from './state.ts';
import type { DbUser } from './users.ts';
import { imageProblem, findInvalidUpload } from './uploads.ts';

const TZ = 'America/Guayaquil';
export const fecha = (d: Date) => d.toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TZ });
export const hora = (d: Date) => d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
const fechaCorta = (d: Date) => fecha(d).slice(0, 5);
export function duracion(fromIso: string | undefined, to: Date) {
  if (!fromIso) return '—';
  const mins = Math.max(0, Math.round((to.getTime() - new Date(fromIso).getTime()) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

export const opSchema = z.object({
  uuid: z.string().uuid(),
  tipo: z.enum(['visita', 'vehiculo', 'empleado', 'asistencia', 'incidencia', 'consigna', 'ronda', 'visita_zonal', 'alerta', 'perfil']),
  action: z.enum(['create', 'salida', 'revisar', 'finalizar']),
  /** For updates: uuid of the record created earlier. */
  ref: z.string().uuid().optional(),
  data: z.record(z.string(), z.any()).default({}),
  at: z.string().datetime({ offset: true }),
});
export type SyncOp = z.infer<typeof opSchema>;

export class Forbidden extends Error {}

interface Ctx { c: pg.PoolClient; user: DbUser; at: Date; op: SyncOp; cliente: string; unidad: string; clienteId?: number; unidadId?: number }

/** Resolve the client/unit the user is assigned to (clientes[].unidades[].agentesIds) or the one sent by the device. */
async function resolveAssignment(c: pg.PoolClient, user: DbUser, data: Json) {
  const clientes: Json[] = (await getKey('clientes', c))?.value || [];
  for (const cl of clientes) for (const u of cl.unidades || []) {
    const explicit = data.unidadId != null && Number(data.unidadId) === u.id;
    if (explicit || (data.unidadId == null && (u.agentesIds || []).includes(user.id))) {
      return { cliente: cl.nombre as string, unidad: u.nominativo as string, clienteId: cl.id as number, unidadId: u.id as number };
    }
  }
  return { cliente: String(data.cliente || '—'), unidad: String(data.unidad || '—') };
}

const s = (v: unknown, max = 2000) => String(v ?? '').slice(0, max);

/** Append a record to a collection (newest first), skipping duplicates by _uuid. */
const append = (ctx: Ctx, key: string, item: Json) =>
  mutateKey(ctx.c, key, (list: Json[]) => (list.some(x => x?._uuid === item._uuid) ? list : [item, ...list]));

/** Patch the record created by `ref` in a collection. */
const patch = (ctx: Ctx, key: string, fn: (item: Json) => Json) =>
  mutateKey(ctx.c, key, (list: Json[]) => list.map(x => (x?._uuid === ctx.op.ref ? fn(x) : x)));


// ---------- Geocerca (rondas / visitas zonales) ----------
/** Radius in meters around a punto de ronda; unit visits use 3×. */
export const GEOCERCA_METROS = Number(process.env.GEOCERCA_METROS || 80);

/** Great-circle distance in meters. */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type GeocercaEstado = 'Validada' | 'Fuera de geocerca' | 'Sin GPS';
/** Compare the scan position with the target. Never rejects: the result is stored with the record. */
export function geocerca(scan: Json, target: Json, radio: number): { geocerca: GeocercaEstado; distanciaMetros: number | null; radioMetros: number } {
  // '' / null / undefined are "no coordinate" (Number('') would be 0).
  const num = (v: unknown) => (v == null || (typeof v === 'string' && !v.trim()) ? NaN : Number(v));
  const lat = num(scan?.lat), lng = num(scan?.lng), tLat = num(target?.lat), tLng = num(target?.lng);
  if (![lat, lng, tLat, tLng].every(Number.isFinite)) return { geocerca: 'Sin GPS', distanciaMetros: null, radioMetros: radio };
  const dist = Math.round(haversine({ lat, lng }, { lat: tLat, lng: tLng }));
  return { geocerca: dist <= radio ? 'Validada' : 'Fuera de geocerca', distanciaMetros: dist, radioMetros: radio };
}

async function findPunto(ctx: Ctx, puntoId: unknown) {
  const clientes: Json[] = (await getKey('clientes', ctx.c))?.value || [];
  for (const cl of clientes) for (const u of cl.unidades || []) for (const p of u.puntosRonda || []) if (String(p.id) === String(puntoId)) return p;
  return null;
}

async function findUnidad(ctx: Ctx, unidadId: unknown) {
  if (unidadId == null) return null;
  const clientes: Json[] = (await getKey('clientes', ctx.c))?.value || [];
  for (const cl of clientes) for (const u of cl.unidades || []) if (String(u.id) === String(unidadId)) return u;
  return null;
}

const handlers: Record<string, (ctx: Ctx) => Promise<{ key: string; version: number }[]>> = {
  async 'visita:create'(ctx) {
    const d = ctx.op.data;
    return [await append(ctx, 'bitacoras', {
      _uuid: ctx.op.uuid, _at: ctx.op.at, fecha: hora(ctx.at), fechaCompleta: fecha(ctx.at), registrador: ctx.user.nombres,
      visitante: s(d.nombres, 200), cedula: s(d.cedula, 20), area: s(d.area, 120), responsable: s(d.responsable, 200),
      empresa: s(d.empresa, 200), cliente: ctx.unidad, clienteNombre: ctx.cliente, observaciones: s(d.observacion),
      horaSalida: '—', estado: 'En Sede',
    })];
  },
  async 'visita:salida'(ctx) {
    return [await patch(ctx, 'bitacoras', x => ({ ...x, horaSalida: hora(ctx.at), obsSalida: s(ctx.op.data.observacion), estado: 'Salida Registrada' }))];
  },
  async 'vehiculo:create'(ctx) {
    const d = ctx.op.data;
    return [await append(ctx, 'vehicularLog', {
      _uuid: ctx.op.uuid, _at: ctx.op.at, placa: s(d.placa, 15).toUpperCase(), conductor: s(d.nombre, 200), cedula: s(d.cedula, 20),
      empresa: s(d.empresa, 200), tipo: s(d.tipo || 'Visita', 40), qr: s(d.qr, 200),
      fechaIngreso: fecha(ctx.at), horaIngreso: hora(ctx.at), fechaSalida: '—', horaSalida: '—',
      observaciones: s(d.observacion), cliente: ctx.cliente, unidad: ctx.unidad, registradoPor: ctx.user.nombres,
    })];
  },
  async 'vehiculo:salida'(ctx) {
    const obs = s(ctx.op.data.observacion);
    return [await patch(ctx, 'vehicularLog', x => ({ ...x, fechaSalida: fecha(ctx.at), horaSalida: hora(ctx.at), observaciones: obs ? `${x.observaciones} · Salida: ${obs}` : x.observaciones }))];
  },
  async 'empleado:create'(ctx) {
    const d = ctx.op.data;
    return [await append(ctx, 'empleadosLog', {
      _uuid: ctx.op.uuid, _at: ctx.op.at, fechaIngreso: fecha(ctx.at), horaIngreso: hora(ctx.at), fechaSalida: '—', horaSalida: '—',
      totalHoras: 'En curso', empleado: s(d.nombre, 200), cedula: s(d.cedula, 20), area: s(d.area, 120), cargo: s(d.cargo, 120),
      registradoPor: ctx.user.nombres, cliente: ctx.cliente, unidad: ctx.unidad, observaciones: s(d.observacion || (d.viaQr ? 'Marcación por QR' : '')),
    })];
  },
  async 'empleado:salida'(ctx) {
    return [await patch(ctx, 'empleadosLog', x => ({ ...x, fechaSalida: fecha(ctx.at), horaSalida: hora(ctx.at), totalHoras: duracion(x._at, ctx.at) }))];
  },
  async 'asistencia:create'(ctx) {
    const d = ctx.op.data;
    if (!d.foto) throw new Forbidden('La selfie de ingreso es obligatoria');
    const fp = imageProblem(d.foto); if (fp) throw new Forbidden(`Selfie rechazada: ${fp}`);
    return [
      await append(ctx, 'asistenciaAgentesLog', {
        _uuid: ctx.op.uuid, _at: ctx.op.at, fecha: fecha(ctx.at), horaIngreso: hora(ctx.at), horaSalida: '—', tiempoLabor: 'En curso',
        nombre: s(d.nombre || ctx.user.nombres, 200), cedula: s(d.cedula, 20), estado: 'Activo', cliente: ctx.cliente, unidad: ctx.unidad,
        perfil: ctx.user.perfil, foto: s(d.foto, 2_000_000), fotoSalida: '',
      }),
      await append(ctx, 'turnos', {
        _uuid: ctx.op.uuid, ingreso: hora(ctx.at), salida: '—', usuario: ctx.user.nombres, perfil: ctx.user.perfil,
        cliente: `${ctx.cliente} - ${ctx.unidad}`, estado: 'INGRESO ACTIVO', estColor: '#16c98d', observaciones: '',
      }),
    ];
  },
  async 'asistencia:salida'(ctx) {
    const foto = s(ctx.op.data.foto, 2_000_000);
    if (!foto) throw new Forbidden('La selfie de salida es obligatoria');
    const fp = imageProblem(foto); if (fp) throw new Forbidden(`Selfie rechazada: ${fp}`);
    return [
      await patch(ctx, 'asistenciaAgentesLog', x => ({ ...x, horaSalida: hora(ctx.at), tiempoLabor: duracion(x._at, ctx.at), estado: 'Turno Finalizado', fotoSalida: foto })),
      await patch(ctx, 'turnos', x => ({ ...x, salida: hora(ctx.at), estado: 'SALIDA REGISTRADA', estColor: '#f6b93b' })),
    ];
  },
  async 'incidencia:create'(ctx) {
    const d = ctx.op.data;
    const fotos = Array.isArray(d.fotos) ? d.fotos.slice(0, 4).map((f: unknown) => s(f, 2_000_000)) : [];
    for (const f of fotos) { const fp = imageProblem(f); if (fp) throw new Forbidden(`Foto rechazada: ${fp}`); }
    const prColor: Record<string, string> = { Alta: '#f1556c', Media: '#f6b93b', Baja: '#16c98d' };
    return [
      await append(ctx, 'incidenciasMovil', {
        _uuid: ctx.op.uuid, _at: ctx.op.at, fecha: fecha(ctx.at), hora: hora(ctx.at), agente: ctx.user.nombres, asunto: s(d.asunto, 200),
        categoria: s(d.categoria, 120), subcategoria: s(d.subcategoria, 120), prioridad: s(d.prioridad, 10), departamento: s(d.departamento, 40),
        area: s(d.area, 120), comentario: s(d.comentario, 500), fotos, cliente: ctx.cliente, unidad: ctx.unidad,
        fechaRevision: '', supervisorRevision: '', observacionLider: '', fechaFinalizada: '', finalizadoPor: '', tiempoFinalizado: '', estado: 'Activo',
      }),
      await append(ctx, 'novedades', {
        _uuid: ctx.op.uuid, estado: 'ACTIVO', estColor: '#f6b93b', fecha: `${fechaCorta(ctx.at)} ${hora(ctx.at)}`, prioridad: s(d.prioridad, 10).toUpperCase(),
        prColor: prColor[d.prioridad] || '#f6b93b', asunto: s(d.asunto, 200), usuario: ctx.user.nombres, observaciones: s(d.comentario, 500),
        fechaRevision: '', supervisorRevision: '', fechaFinalizada: '', finalizadoPor: '', tiempoFinalizado: '',
      }),
    ];
  },
  async 'incidencia:revisar'(ctx) {
    if (!['Supervisor', 'Líder Zonal', 'Coordinador', 'Administrador'].includes(ctx.user.perfil)) throw new Forbidden('Solo supervisión puede revisar incidencias');
    const f = `${fecha(ctx.at)} ${hora(ctx.at)}`;
    return [
      await patch(ctx, 'incidenciasMovil', x => ({ ...x, fechaRevision: f, supervisorRevision: ctx.user.nombres, observacionLider: s(ctx.op.data.observacion, 500) || x.observacionLider, estado: 'En Revisión' })),
      await patch(ctx, 'novedades', x => ({ ...x, estado: 'EN REVISIÓN', estColor: '#6A5AE0', fechaRevision: `${fechaCorta(ctx.at)} ${hora(ctx.at)}`, supervisorRevision: ctx.user.nombres })),
    ];
  },
  /** Only a Líder Zonal (or the administrator) may close an incident. */
  async 'incidencia:finalizar'(ctx) {
    if (!['Líder Zonal', 'Administrador'].includes(ctx.user.perfil)) throw new Forbidden('Solo el Líder Zonal puede finalizar incidencias');
    const f = `${fecha(ctx.at)} ${hora(ctx.at)}`;
    const quien = `${ctx.user.nombres} (${ctx.user.perfil})`;
    const obs = s(ctx.op.data.observacion, 500);
    return [
      await patch(ctx, 'incidenciasMovil', x => ({
        ...x, fechaRevision: x.fechaRevision || f, supervisorRevision: x.supervisorRevision || ctx.user.nombres,
        observacionLider: obs || x.observacionLider, fechaFinalizada: f, finalizadoPor: quien, tiempoFinalizado: duracion(x._at, ctx.at), estado: 'Finalizado',
      })),
      await patch(ctx, 'novedades', x => ({ ...x, estado: 'FINALIZADO', estColor: '#16c98d', fechaFinalizada: `${fechaCorta(ctx.at)} ${hora(ctx.at)}`, finalizadoPor: quien })),
    ];
  },
  async 'consigna:create'(ctx) {
    const d = ctx.op.data;
    const fin = s(d.fechaFinalizacion, 10);
    return [await append(ctx, 'consignasLog', {
      _uuid: ctx.op.uuid, _at: ctx.op.at, Asunto: s(d.asunto, 200), 'De Quién': s(d.deQuien, 200), 'A Quién': s(d.aQuien, 200),
      'Fecha Recibido': fecha(ctx.at), 'Fecha Finalización': fin ? fin.split('-').reverse().join('/') : '—',
      'Agente Entregó': s(d.agenteEntrega || ctx.user.nombres, 200), 'Agente Receptó': s(d.agenteRecepta || '—', 200),
      Estado: 'Pendiente', 'Días de Retraso': 0, Cliente: ctx.cliente, Unidad: ctx.unidad,
    })];
  },
  async 'consigna:finalizar'(ctx) {
    return [await patch(ctx, 'consignasLog', x => ({ ...x, Estado: 'Finalizada', 'Agente Receptó': x['Agente Receptó'] !== '—' ? x['Agente Receptó'] : ctx.user.nombres, 'Fecha Cierre': fecha(ctx.at) }))];
  },
  async 'ronda:create'(ctx) {
    const d = ctx.op.data;
    const punto = await findPunto(ctx, d.puntoId);
    const geo = geocerca(d, punto, GEOCERCA_METROS);
    const gps = d.lat != null ? `${d.lat}, ${d.lng}` : '—';
    const fuera = geo.geocerca === 'Fuera de geocerca';
    const estado = fuera ? 'FUERA DE GEOCERCA' : d.fueraDeHorario ? 'FUERA DE HORARIO' : 'FINALIZADA';
    return [
      await append(ctx, 'checkIn', { _uuid: ctx.op.uuid, fecha: hora(ctx.at), agente: ctx.user.nombres, punto: s(d.puntoNombre, 120), cliente: ctx.cliente, lat: gps, ...geo }),
      await append(ctx, 'rondas', {
        _uuid: ctx.op.uuid, _at: ctx.op.at, fecha: fechaCorta(ctx.at), horario: s(d.horario || hora(ctx.at), 20), ronda: s(d.ronda || 'Ronda programada', 120),
        agente: ctx.user.nombres, punto: s(d.puntoNombre, 120), estado,
        estColor: estado === 'FINALIZADA' ? '#16c98d' : '#f6b93b',
        observaciones: `Marcación ${d.via === 'nfc' ? 'NFC' : 'QR'} · GPS ${gps} · ${geo.geocerca}${geo.distanciaMetros != null ? ` (${geo.distanciaMetros} m)` : ''}`,
        cliente: ctx.cliente, unidad: ctx.unidad, ...geo,
      }),
    ];
  },
  async 'visita_zonal:create'(ctx) {
    const d = ctx.op.data;
    const unidad = await findUnidad(ctx, ctx.unidadId ?? d.unidadId);
    const geo = geocerca(d, unidad, GEOCERCA_METROS * 3);
    return [await append(ctx, 'rondasSup', {
      _uuid: ctx.op.uuid, _at: ctx.op.at, fecha: `${fechaCorta(ctx.at)} ${hora(ctx.at)}`, supervisor: ctx.user.nombres, guardia: s(d.guardia || '—', 200),
      lat: d.lat != null ? `${d.lat}, ${d.lng}` : '—', cliente: `${ctx.cliente} - ${ctx.unidad}`,
      observaciones: `Ingreso a unidad (QR) · ${geo.geocerca}${geo.distanciaMetros != null ? ` (${geo.distanciaMetros} m)` : ''}`, horaSalida: '—', ...geo,
    })];
  },
  async 'visita_zonal:salida'(ctx) {
    return [await patch(ctx, 'rondasSup', x => ({ ...x, horaSalida: hora(ctx.at), observaciones: `Visita de ${duracion(x._at, ctx.at)}${ctx.op.data.observacion ? ' · ' + s(ctx.op.data.observacion, 300) : ''}` }))];
  },
  async 'alerta:create'(ctx) {
    const d = ctx.op.data;
    const tipo = d.tipo === 'EMERGENCIA' ? 'EMERGENCIA' : 'PÁNICO';
    return [await append(ctx, 'eventos', {
      _uuid: ctx.op.uuid, _at: ctx.op.at, tipo, tipoColor: tipo === 'PÁNICO' ? '#f1556c' : '#f6b93b', fecha: `${fechaCorta(ctx.at)} ${hora(ctx.at)}`,
      estado: 'VIGENTE', estColor: '#f1556c', usuario: ctx.user.nombres, cliente: `${ctx.cliente} - ${ctx.unidad}`,
      observaciones: d.lat != null ? `GPS ${d.lat}, ${d.lng}` : 'Sin GPS',
    })];
  },
  async 'perfil:create'(ctx) {
    const d = ctx.op.data;
    const extra = { tipoSangre: s(d.tipoSangre, 5), fechaNacimiento: s(d.fechaNacimiento, 10) };
    await ctx.c.query(`UPDATE usuarios SET extra = extra || $2::jsonb, updated_at = now() WHERE id = $1`, [ctx.user.id, JSON.stringify(extra)]);
    return [];
  },
};

export const supportedOps = Object.keys(handlers);

/**
 * Apply one operation inside the caller's transaction. Returns touched collections, or `duplicate`
 * when this uuid+action was already applied (safe re-send after a flaky connection).
 */
export async function applyOp(c: pg.PoolClient, user: DbUser, op: SyncOp) {
  const handler = handlers[`${op.tipo}:${op.action}`];
  if (!handler) throw new Forbidden(`Operación no soportada: ${op.tipo}:${op.action}`);
  if (op.action !== 'create' && !op.ref) throw new Forbidden('Falta ref para la actualización');
  // Every embedded file in any record must be a real image (checked by content, not by name).
  const bad = findInvalidUpload(op.data);
  if (bad) throw new Forbidden(`Archivo rechazado: ${bad}`);
  const ins = await c.query(
    `INSERT INTO registros (client_uuid, action, tipo, usuario_id, data, captured_at) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (client_uuid, action) DO NOTHING RETURNING id`,
    [op.uuid, op.action, op.tipo, user.id, JSON.stringify({ ...op.data, ref: op.ref }), op.at],
  );
  if (!ins.rowCount) return { duplicate: true, touched: [] as { key: string; version: number }[] };
  const assignment = await resolveAssignment(c, user, op.data);
  const touched = await handler({ c, user, op, at: new Date(op.at), ...assignment });
  return { duplicate: false, touched };
}
