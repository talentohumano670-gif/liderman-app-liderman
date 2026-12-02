/**
 * Indicators for Visión Estratégica and the Command Center, computed from the live SOC collections.
 *
 * Pure functions (no React, no store) so they can be unit-tested. Records created by phones carry `_at`
 * (ISO capture time); seed/legacy records only have es-EC strings ('dd/mm/yyyy', 'dd/mm HH:MM', 'HH:MM'),
 * which the parsers below handle. Records without a parseable date are treated as "undated" and are kept
 * by period filters (never silently dropped), matching the Command Center's table filter.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export type Period = 'hoy' | '7d' | '30d' | 'todo';

export interface MetricsInput {
  bitacoras?: Row[]; vehicularLog?: Row[]; empleadosLog?: Row[]; asistenciaAgentesLog?: Row[]; turnos?: Row[];
  incidenciasMovil?: Row[]; novedades?: Row[]; rondas?: Row[]; rondasSup?: Row[]; checkIn?: Row[]; eventos?: Row[];
  hombreOperativo?: Row[]; clientes?: Row[]; colaboradores?: Row[];
}
export interface Filter { clienteId?: string | number | null; period: Period; now?: Date }

export const PERIODS: { key: Period; label: string; days: number }[] = [
  { key: 'hoy', label: 'Hoy', days: 1 },
  { key: '7d', label: 'Últimos 7 días', days: 7 },
  { key: '30d', label: 'Últimos 30 días', days: 30 },
  { key: 'todo', label: 'Todo el historial', days: 0 },
];

const SUPERVISION = new Set(['Supervisor', 'Líder Zonal', 'Coordinador']);
/** Review SLA for incidents (registro → revisión), as shown on the design's chart title. */
export const SLA_MINUTES = 18;

// ---------------------------------------------------------------- parsing helpers

const TIME_RE = /(\d{1,2}):(\d{2})/;
const DMY_RE = /^\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/;

/** Parse 'dd/mm/yyyy[ HH:MM]' or 'dd/mm[ HH:MM]' (year inferred from `now`). Returns null when there is no date. */
export function parseEsDate(value: unknown, now: Date = new Date(), time?: unknown): Date | null {
  const s = String(value ?? '').trim();
  const m = DMY_RE.exec(s);
  if (!m) return null;
  const day = Number(m[1]), month = Number(m[2]);
  if (!day || !month || month > 12 || day > 31) return null;
  let year = m[3] ? Number(m[3]) : now.getFullYear();
  if (year < 100) year += 2000;
  const t = TIME_RE.exec(s.slice(m[0].length)) || TIME_RE.exec(String(time ?? ''));
  const d = new Date(year, month - 1, day, t ? Number(t[1]) : 0, t ? Number(t[2]) : 0);
  // 'dd/mm' without year that would land in the future belongs to last year.
  if (!m[3] && d.getTime() - now.getTime() > 36 * 3600e3) d.setFullYear(year - 1);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Minutes since midnight from any 'HH:MM' inside the value; null when absent ('—', ''). */
export function minutesOf(value: unknown): number | null {
  const t = TIME_RE.exec(String(value ?? ''));
  return t ? Number(t[1]) * 60 + Number(t[2]) : null;
}

const iso = (v: unknown): Date | null => {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Capture date of a record: `_at` first, then the collection's own date (+ time) fields. */
export function recordDate(r: Row, now: Date = new Date()): Date | null {
  return iso(r._at)
    || parseEsDate(r.fechaCompleta, now, r.fecha)
    || parseEsDate(r.fechaIngreso, now, r.horaIngreso)
    || parseEsDate(r.fecha, now, r.hora ?? r.horaIngreso ?? r.horario)
    || parseEsDate(r['Fecha Recibido'], now);
}

/** Hour of day (0-23) of a record, also for undated seed records that only carry 'HH:MM'. */
export function recordHour(r: Row, now: Date = new Date()): number | null {
  const d = iso(r._at);
  if (d) return d.getHours();
  const m = minutesOf(r.hora) ?? minutesOf(r.horaIngreso) ?? minutesOf(r.fecha) ?? minutesOf(r.horario);
  if (m != null) return Math.floor(m / 60) % 24;
  const any = recordDate(r, now);
  return any ? any.getHours() : null;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Undated records are kept; dated ones must fall inside the period ending `now`. */
export function inPeriod(d: Date | null, period: Period, now: Date = new Date()): boolean {
  if (!d || period === 'todo') return true;
  const days = PERIODS.find(p => p.key === period)!.days;
  const from = startOfDay(now);
  from.setDate(from.getDate() - (days - 1));
  return d.getTime() >= from.getTime() && d.getTime() <= now.getTime() + 60_000;
}

export const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const fmtMin = (m: number | null) => (m == null ? '—' : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`);
const fmtPct = (n: number) => `${n}%`;
const isOpen = (v: unknown) => v == null || v === '' || v === '—';
const norm = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Count values by key, sorted desc, top N plus "Otros". */
export function countBy(rows: Row[], key: (r: Row) => string, top = 5): { labels: string[]; values: number[] } {
  const m = new Map<string, number>();
  for (const r of rows) { const k = key(r) || 'Sin dato'; m.set(k, (m.get(k) || 0) + 1); }
  const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
  const head = sorted.slice(0, top), rest = sorted.slice(top).reduce((a, [, v]) => a + v, 0);
  if (rest) head.push(['Otros', rest]);
  return { labels: head.map(h => h[0]), values: head.map(h => h[1]) };
}

/** Bucket record hours into `size`-hour slots starting at `from`. */
export function hourBuckets(rows: Row[], now: Date, size: number, from = 0, to = 24): number[] {
  const out = Array(Math.ceil((to - from) / size)).fill(0);
  for (const r of rows) {
    const h = recordHour(r, now);
    if (h == null || h < from || h >= to) continue;
    out[Math.floor((h - from) / size)]++;
  }
  return out;
}

const haversineKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
export const trailKm = (pts: { lat: number; lng: number }[]) => pts.slice(1).reduce((km, p, i) => km + haversineKm(pts[i], p), 0);

// ---------------------------------------------------------------- scoping (cliente + period)

interface Scope { now: Date; period: Period; names: string[] | null; unidades: Row[]; clientes: Row[] }

function scopeOf(data: MetricsInput, f: Filter): Scope {
  const now = f.now || new Date();
  const clientes = data.clientes || [];
  const sel = f.clienteId ? clientes.find(c => String(c.id) === String(f.clienteId)) : undefined;
  const scoped = sel ? [sel] : clientes;
  const unidades = scoped.flatMap(c => (c.unidades || []).map((u: Row) => ({ ...u, clienteNombre: c.nombre })));
  const names = sel ? [sel.nombre, ...(sel.unidades || []).map((u: Row) => u.nominativo)].filter(Boolean).map(norm) : null;
  return { now, period: f.period, names, unidades, clientes: scoped };
}

/** Does a record belong to the selected cliente? (matches cliente name or any of its unidad names). */
function inCliente(r: Row, sc: Scope): boolean {
  if (!sc.names) return true;
  const fields = [r.cliente, r.clienteNombre, r.unidad, r.Cliente, r.Unidad].filter(Boolean).map(norm);
  return fields.some(v => sc.names!.some(n => v === n || v.includes(n) || n.includes(v)));
}

const pick = (rows: Row[] | undefined, sc: Scope, usePeriod = true) =>
  (rows || []).filter(r => inCliente(r, sc) && (!usePeriod || inPeriod(recordDate(r, sc.now), sc.period, sc.now)));

// ---------------------------------------------------------------- shared derivations

/** Visitors still inside: 'En Sede' (phones) or no exit recorded (seed rows have no estado). */
export const visitaDentro = (r: Row) => (r.estado ? r.estado === 'En Sede' : isOpen(r.horaSalida));
export const sinSalida = (r: Row) => isOpen(r.horaSalida);

export interface Incident { date: Date | null; review: Date | null; prioridad: 'Alta' | 'Media' | 'Baja' | ''; categoria: string; finalizado: boolean; row: Row }

/** Incidents from incidenciasMovil plus Command Center novedades not already projected from a phone record. */
export function incidents(data: MetricsInput, now: Date): Incident[] {
  const movil = data.incidenciasMovil || [];
  const uuids = new Set(movil.map(i => i._uuid).filter(Boolean));
  const normP = (p: unknown) => { const n = norm(p); return n.startsWith('alt') ? 'Alta' : n.startsWith('med') ? 'Media' : n.startsWith('baj') ? 'Baja' : ''; };
  const fromMovil = movil.map(r => ({
    date: recordDate(r, now), review: parseEsDate(r.fechaRevision, now), prioridad: normP(r.prioridad) as Incident['prioridad'],
    categoria: r.categoria || 'Sin categoría', finalizado: norm(r.estado).startsWith('finaliz'), row: r,
  }));
  const fromNov = (data.novedades || []).filter(r => !r._uuid || !uuids.has(r._uuid)).map(r => ({
    date: iso(r._at) || parseEsDate(r.fecha, now), review: parseEsDate(r.fechaRevision, now), prioridad: normP(r.prioridad) as Incident['prioridad'],
    categoria: r.categoria || 'Sin categoría', finalizado: norm(r.estado).startsWith('finaliz'), row: r,
  }));
  return [...fromMovil, ...fromNov];
}

const responseMin = (i: Incident) => (i.date && i.review ? Math.max(0, (i.review.getTime() - i.date.getTime()) / 60000) : null);

/** Days covered by the period (for planned rounds). "Todo" uses the span of the dated rondas, min 1. */
function periodDays(sc: Scope, rondas: Row[]): number {
  if (sc.period !== 'todo') return PERIODS.find(p => p.key === sc.period)!.days;
  const ds = rondas.map(r => recordDate(r, sc.now)).filter((d): d is Date => !!d).map(d => startOfDay(d).getTime());
  return ds.length ? Math.round((Math.max(...ds) - Math.min(...ds)) / 864e5) + 1 : 1;
}

/** Planned marks per day: each punto de ronda × its `veces` (default 1). */
const plannedPerDay = (unidades: Row[]) => unidades.reduce((n, u) => n + (u.puntosRonda || []).reduce((m: number, p: Row) => m + (Number(p.veces) || 1), 0), 0);

/** Usual shift starts used to estimate relief punctuality (no per-person roster times are stored yet). */
const SHIFT_STARTS = [6, 7, 8, 14, 15, 18, 19, 22].map(h => h * 60);
const PUNCTUAL_TOLERANCE = 10;
export function puntual(hora: unknown): boolean | null {
  const m = minutesOf(hora);
  if (m == null) return null;
  return SHIFT_STARTS.some(s => m >= s - 30 && m <= s + PUNCTUAL_TOLERANCE);
}

// ---------------------------------------------------------------- Command Center

export interface CommandCenterKpis {
  agentesEnTurno: number; supervisoresActivos: number;
  incidencias: { alta: number; media: number; baja: number; total: number };
  personalDentro: number; dentro: { visitas: number; empleados: number; vehiculos: number };
  bitacora: { total: number; visitantes: number; empleados: number; transportistas: number };
  alarmasVigentes: number;
}

/**
 * Command Center counters. Live counters (en turno, dentro de instalaciones) ignore dates; registered
 * counters (incidencias, bitácora) honor the Command Center's own cliente / fecha filters.
 */
export function commandCenter(data: MetricsInput, opts: { clienteId?: string | number | null; desde?: string; hasta?: string; now?: Date; presence?: { name: string; perfil: string; activo: boolean }[] }): CommandCenterKpis {
  const now = opts.now || new Date();
  const sc = scopeOf(data, { clienteId: opts.clienteId, period: 'todo', now });
  const d0 = opts.desde ? new Date(`${opts.desde}T00:00:00`) : null;
  const d1 = opts.hasta ? new Date(`${opts.hasta}T23:59:59`) : null;
  const inRange = (d: Date | null) => !d || ((!d0 || d >= d0) && (!d1 || d <= d1));
  const reg = (rows?: Row[]) => (rows || []).filter(r => inCliente(r, sc) && inRange(recordDate(r, now)));

  const activos = (data.asistenciaAgentesLog || []).filter(r => r.estado === 'Activo' && inCliente(r, sc));
  const agentes = new Set(activos.filter(r => !SUPERVISION.has(r.perfil)).map(r => norm(r.nombre)));
  const sup = new Set(activos.filter(r => SUPERVISION.has(r.perfil)).map(r => norm(r.nombre)));
  // Supervisors rarely mark attendance: an open app session also counts (global, presence has no cliente).
  if (!sc.names) for (const p of opts.presence || []) if (p.activo && SUPERVISION.has(p.perfil)) sup.add(norm(p.name));

  const inc = incidents(data, now).filter(i => inCliente(i.row, sc) && inRange(i.date));
  const visitas = (data.bitacoras || []).filter(r => inCliente(r, sc) && visitaDentro(r)).length;
  const empleados = (data.empleadosLog || []).filter(r => inCliente(r, sc) && sinSalida(r)).length;
  const vehiculos = (data.vehicularLog || []).filter(r => inCliente(r, sc) && sinSalida(r)).length;
  const bv = reg(data.bitacoras).length, be = reg(data.empleadosLog).length, bt = reg(data.vehicularLog).length;

  return {
    agentesEnTurno: agentes.size, supervisoresActivos: sup.size,
    incidencias: { alta: inc.filter(i => i.prioridad === 'Alta').length, media: inc.filter(i => i.prioridad === 'Media').length, baja: inc.filter(i => i.prioridad === 'Baja').length, total: inc.length },
    personalDentro: visitas + empleados + vehiculos, dentro: { visitas, empleados, vehiculos },
    bitacora: { total: bv + be + bt, visitantes: bv, empleados: be, transportistas: bt },
    alarmasVigentes: (data.eventos || []).filter(e => inCliente(e, sc) && norm(e.estado) === 'vigente').length,
  };
}

// ---------------------------------------------------------------- Visión Estratégica

export interface Kpi { value: string | number; label: string; icon: string; color: string }
export interface Series { categories: string[]; series: { name: string; data: number[] }[] }
export interface Pie { labels: string[]; values: number[] }
export interface Feed { columns: string[]; rows: string[][] }

export interface Resumen {
  radar: Series; novedades: Series; puntos: { punto: string; checks: number; sla: string }[]; spectrum: number[];
  recursos: Pie; slaRespuesta: number; flujo: Series; cumplimientoRondas: number; hombreOperativo: number; alarmasAtendidas: number;
}

export interface People { name: string; role: string; perfil: string; activo: boolean }

export function resumen(data: MetricsInput, f: Filter, people: People[] = []): Resumen {
  const sc = scopeOf(data, f);
  const rondas = pick(data.rondas, sc);
  const zonaDeUnidad = new Map(sc.unidades.map(u => [norm(u.nominativo), u.zona || 'Sin zona']));
  const zonas = [...new Set(sc.unidades.map(u => u.zona || 'Sin zona'))];
  const days = periodDays(sc, rondas);
  const planned = zonas.map(z => plannedPerDay(sc.unidades.filter(u => (u.zona || 'Sin zona') === z)) * days);
  const done = zonas.map(z => rondas.filter(r => zonaDeUnidad.get(norm(r.unidad)) === z).length);

  const inc = incidents(data, sc.now).filter(i => inCliente(i.row, sc) && inPeriod(i.date, sc.period, sc.now));
  const incRows = inc.map(i => ({ ...i.row, _at: i.date?.toISOString() }));
  const reviewed = inc.filter(i => i.review).map(i => ({ _at: i.review!.toISOString() }));

  const checks = pick(data.checkIn, sc);
  const byPunto = countBy([...checks, ...rondas], r => r.punto || '', 3);
  const puntos = byPunto.labels.filter(l => l !== 'Otros').map(p => {
    const rs = rondas.filter(r => r.punto === p);
    const ok = rs.filter(r => norm(r.estado) === 'finalizada').length;
    return { punto: p, checks: byPunto.values[byPunto.labels.indexOf(p)], sla: rs.length ? fmtPct(pct(ok, rs.length)) : '—' };
  });

  const timed = inc.map(responseMin).filter((m): m is number => m != null);
  const allEvents = [...pick(data.bitacoras, sc), ...pick(data.vehicularLog, sc), ...pick(data.empleadosLog, sc), ...incRows, ...pick(data.eventos, sc), ...checks];
  const eventos = pick(data.eventos, sc);
  const ho = pick(data.hombreOperativo, sc);
  const plannedTotal = planned.reduce((a, b) => a + b, 0);
  const doneTotal = rondas.length;

  return {
    radar: zonas.length ? { categories: zonas, series: [{ name: 'Planificadas', data: planned }, { name: 'Ejecutadas', data: done }] } : { categories: ['Sin datos'], series: [{ name: 'Planificadas', data: [0] }, { name: 'Ejecutadas', data: [0] }] },
    novedades: { categories: ['00h', '04h', '08h', '12h', '16h', '20h'], series: [{ name: 'Alertas', data: hourBuckets(incRows, sc.now, 4) }, { name: 'Respuesta', data: hourBuckets(reviewed, sc.now, 4) }] },
    puntos,
    spectrum: hourBuckets(allEvents, sc.now, 1.5),
    recursos: {
      labels: ['Agentes', 'Supervisores', 'Líderes Zonales'],
      values: [people.filter(p => p.role === 'agentes').length, people.filter(p => p.role !== 'agentes' && p.perfil !== 'Líder Zonal').length, people.filter(p => p.perfil === 'Líder Zonal').length],
    },
    slaRespuesta: Math.round(pct(timed.filter(m => m <= SLA_MINUTES).length, timed.length)),
    flujo: { categories: ['00', '03', '06', '09', '12', '15', '18', '21'], series: [{ name: 'Eventos', data: hourBuckets(allEvents, sc.now, 3) }] },
    cumplimientoRondas: Math.round(plannedTotal ? Math.min(100, pct(doneTotal, plannedTotal)) : pct(rondas.filter(r => norm(r.estado) === 'finalizada').length, rondas.length)),
    hombreOperativo: Math.round(pct(ho.filter(h => norm(h.estado) === 'revisado').length, ho.length)),
    alarmasAtendidas: Math.round(pct(eventos.filter(e => norm(e.estado) === 'atendido').length, eventos.length)),
  };
}

export interface Subview { kpis: Kpi[]; chart1: Series | Pie | number; chart2: Series | Pie | number; feed: Feed | null }

export function visitantes(data: MetricsInput, f: Filter): Subview {
  const sc = scopeOf(data, f);
  const rows = pick(data.bitacoras, sc);
  const estadias = rows.map(r => {
    const a = minutesOf(r.fecha) ?? minutesOf(r.horaIngreso), b = minutesOf(r.horaSalida);
    return a != null && b != null ? (b - a + 1440) % 1440 : null;
  }).filter((m): m is number => m != null);
  const conId = rows.filter(r => String(r.cedula ?? '').trim()).length;
  const area = countBy(rows, r => r.area || r.cliente || '');
  const recent = [...rows].sort((a, b) => (recordDate(b, sc.now)?.getTime() || 0) - (recordDate(a, sc.now)?.getTime() || 0)).slice(0, 6);
  return {
    kpis: [
      { value: rows.length, label: 'Visitantes del Período', icon: 'ri-user-shared-line', color: '#6A5AE0' },
      { value: (data.bitacoras || []).filter(r => inCliente(r, sc) && visitaDentro(r)).length, label: 'Activos en Instalaciones', icon: 'ri-user-location-line', color: '#16c98d' },
      { value: fmtMin(avg(estadias)), label: 'Tiempo Promedio Estadía', icon: 'ri-time-line', color: '#f6b93b' },
      { value: rows.length ? fmtPct(pct(conId, rows.length)) : '—', label: 'Identificación con Cédula', icon: 'ri-shield-check-line', color: '#6A5AE0' },
    ],
    chart1: area,
    chart2: { categories: ['6h', '8h', '10h', '12h', '14h', '16h', '18h', '20h'], series: [{ name: 'Ingresos', data: hourBuckets(rows, sc.now, 2, 6, 22) }] },
    feed: { columns: ['Hora', 'Visitante', 'Empresa', 'Área', 'Estado'], rows: recent.map(r => [String(r.fecha || '—'), r.visitante || '—', r.empresa || '—', r.area || r.cliente || '—', visitaDentro(r) ? 'En Sede' : 'Salida Registrada']) },
  };
}

export function vehicular(data: MetricsInput, f: Filter): Subview {
  const sc = scopeOf(data, f);
  const rows = pick(data.vehicularLog, sc);
  const patio = rows.map(r => {
    const a = parseEsDate(r.fechaIngreso, sc.now, r.horaIngreso) || iso(r._at), b = parseEsDate(r.fechaSalida, sc.now, r.horaSalida);
    return a && b ? Math.max(0, (b.getTime() - a.getTime()) / 60000) : null;
  }).filter((m): m is number => m != null);
  const week = Array.from({ length: 7 }, (_, i) => { const d = startOfDay(sc.now); d.setDate(d.getDate() - (6 - i)); return d; });
  const dayIdx = (d: Date | null) => (d ? week.findIndex(w => startOfDay(d).getTime() === w.getTime()) : -1);
  const ins = Array(7).fill(0), outs = Array(7).fill(0);
  for (const r of (data.vehicularLog || []).filter(r => inCliente(r, sc))) {
    const i = dayIdx(parseEsDate(r.fechaIngreso, sc.now, r.horaIngreso) || iso(r._at)); if (i >= 0) ins[i]++;
    const o = dayIdx(parseEsDate(r.fechaSalida, sc.now, r.horaSalida)); if (o >= 0) outs[o]++;
  }
  const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return {
    kpis: [
      { value: rows.length, label: 'Vehículos Ingresados', icon: 'ri-truck-line', color: '#6A5AE0' },
      { value: (data.vehicularLog || []).filter(r => inCliente(r, sc) && sinSalida(r)).length, label: 'Vehículos en Patio', icon: 'ri-parking-box-line', color: '#f6b93b' },
      { value: rows.filter(r => !sinSalida(r)).length, label: 'Salidas Registradas', icon: 'ri-logout-box-r-line', color: '#16c98d' },
      { value: fmtMin(avg(patio)), label: 'Tiempo Promedio en Patio', icon: 'ri-timer-line', color: '#6A5AE0' },
    ],
    chart1: { categories: week.map(d => dias[d.getDay()]), series: [{ name: 'Ingresos', data: ins }, { name: 'Salidas', data: outs }] },
    chart2: countBy(rows, r => r.empresa || 'Sin empresa'),
    feed: { columns: ['Placa', 'Tipo', 'Conductor', 'Empresa', 'Estado'], rows: rows.slice(0, 6).map(r => [r.placa || '—', r.tipo || '—', r.conductor || '—', r.empresa || '—', sinSalida(r) ? 'En Patio' : 'Salida OK']) },
  };
}

export function incidenciasView(data: MetricsInput, f: Filter): Subview {
  const sc = scopeOf(data, f);
  const inc = incidents(data, sc.now).filter(i => inCliente(i.row, sc) && inPeriod(i.date, sc.period, sc.now));
  const timed = inc.map(responseMin).filter((m): m is number => m != null);
  const cat = countBy(inc.map(i => i.row), r => r.categoria || 'Sin categoría');
  return {
    kpis: [
      { value: inc.length, label: 'Incidencias del Período', icon: 'ri-error-warning-line', color: '#6A5AE0' },
      { value: inc.filter(i => i.prioridad === 'Alta').length, label: 'Alta Prioridad', icon: 'ri-alarm-warning-line', color: '#f1556c' },
      { value: fmtMin(avg(timed)), label: 'Tiempo Medio de Respuesta', icon: 'ri-timer-flash-line', color: '#f6b93b' },
      { value: inc.length ? fmtPct(pct(inc.filter(i => i.finalizado).length, inc.length)) : '—', label: 'Resueltas y Concluidas', icon: 'ri-checkbox-circle-line', color: '#16c98d' },
    ],
    chart1: { categories: cat.labels.length ? cat.labels : ['Sin datos'], series: [{ name: 'Incidencias', data: cat.values.length ? cat.values : [0] }] },
    chart2: Math.round(pct(timed.filter(m => m <= SLA_MINUTES).length, timed.length)),
    feed: null,
  };
}

export function asistenciaAgentes(data: MetricsInput, f: Filter): Subview {
  const sc = scopeOf(data, f);
  const rows = pick(data.asistenciaAgentesLog, sc);
  const activos = (data.asistenciaAgentesLog || []).filter(r => r.estado === 'Activo' && inCliente(r, sc));
  const conAgentes = sc.unidades.filter(u => (u.agentesIds || []).length);
  const cubiertas = conAgentes.filter(u => activos.some(a => norm(a.unidad) === norm(u.nominativo)));
  const marks = rows.map(r => puntual(r.horaIngreso)).filter((v): v is boolean => v != null);
  const unidades = [...new Set(rows.map(r => r.unidad).filter(Boolean))].slice(0, 6) as string[];
  const cobertura = Math.round(pct(cubiertas.length, conAgentes.length));
  return {
    kpis: [
      { value: conAgentes.length ? fmtPct(cobertura) : '—', label: 'Cobertura de Puestos', icon: 'ri-shield-check-line', color: '#16c98d' },
      { value: new Set(activos.filter(a => !SUPERVISION.has(a.perfil)).map(a => norm(a.nombre))).size, label: 'Agentes Activos en Turno', icon: 'ri-user-star-line', color: '#6A5AE0' },
      { value: marks.length ? fmtPct(pct(marks.filter(Boolean).length, marks.length)) : '—', label: 'Puntualidad en Relevo', icon: 'ri-time-line', color: '#6A5AE0' },
      { value: conAgentes.length - cubiertas.length, label: 'Puestos Descubiertos', icon: conAgentes.length - cubiertas.length ? 'ri-error-warning-fill' : 'ri-checkbox-circle-fill', color: conAgentes.length - cubiertas.length ? '#f1556c' : '#16c98d' },
    ],
    chart1: {
      categories: unidades.length ? unidades : ['Sin datos'],
      series: [{ name: 'Puntualidad', data: unidades.length ? unidades.map(u => { const m = rows.filter(r => r.unidad === u).map(r => puntual(r.horaIngreso)).filter((v): v is boolean => v != null); return Math.round(pct(m.filter(Boolean).length, m.length)); }) : [0] }],
    },
    chart2: cobertura,
    feed: null,
  };
}

export function asistenciaPersonal(data: MetricsInput, f: Filter): Subview {
  const sc = scopeOf(data, f);
  const ids = new Set(sc.clientes.map(c => c.id));
  const colab = (data.colaboradores || []).filter(c => !f.clienteId || ids.has(c.clienteId));
  const dentro = (data.empleadosLog || []).filter(r => inCliente(r, sc) && sinSalida(r)).length;
  const ingresos = pick(data.empleadosLog, sc).length;
  const activos = colab.filter(c => norm(c.estado) === 'activo').length;
  const permiso = colab.filter(c => norm(c.estado).includes('permiso')).length;
  const vac = colab.filter(c => norm(c.estado).includes('vacacion')).length;
  const aforo = Math.round(Math.min(100, pct(dentro, activos)));
  return {
    kpis: [
      { value: dentro, label: 'Personal en Sede Ahora', icon: 'ri-building-line', color: '#16c98d' },
      { value: ingresos, label: 'Ingresos del Período', icon: 'ri-login-box-line', color: '#f6b93b' },
      { value: activos ? fmtPct(aforo) : '—', label: 'Aforo Ocupado (vs. activos)', icon: 'ri-pie-chart-line', color: '#6A5AE0' },
      { value: permiso + vac, label: 'Con Permiso / Vacaciones', icon: 'ri-calendar-close-line', color: '#6A5AE0' },
    ],
    chart1: aforo,
    chart2: colab.length ? { labels: ['Activos', 'Con Permiso', 'Vacaciones'], values: [activos, permiso, vac] } : { labels: ['Sin datos'], values: [0] },
    feed: null,
  };
}

export function rondasAgentes(data: MetricsInput, f: Filter): Subview {
  const sc = scopeOf(data, f);
  const rondas = pick(data.rondas, sc);
  const checks = pick(data.checkIn, sc);
  const planned = plannedPerDay(sc.unidades) * periodDays(sc, rondas);
  const fuera = rondas.filter(r => norm(r.estado).includes('fuera')).length;
  const efect = planned ? Math.min(100, pct(rondas.length, planned)) : pct(rondas.filter(r => norm(r.estado) === 'finalizada').length, rondas.length);
  const omisiones = Math.max(0, planned - rondas.length);
  // Phone marks write both a checkIn and a rondas row with the same _uuid: count each mark once.
  const marks = [...rondas, ...checks.filter(c => !c._uuid || !rondas.some(r => r._uuid === c._uuid))];
  return {
    kpis: [
      { value: planned, label: 'Rondas Planificadas', icon: 'ri-route-line', color: '#6A5AE0' },
      { value: rondas.length, label: 'Puntos Marcados (QR)', icon: 'ri-qr-code-line', color: '#16c98d' },
      { value: fuera, label: 'Fuera de Horario', icon: 'ri-time-line', color: fuera ? '#f6b93b' : '#6A5AE0' },
      { value: omisiones, label: 'Alertas de Omisión', icon: omisiones ? 'ri-error-warning-fill' : 'ri-checkbox-circle-fill', color: omisiones ? '#f1556c' : '#16c98d' },
    ],
    chart1: { categories: ['0-4h', '4-8h', '8-12h', '12-16h', '16-20h', '20-24h'], series: [{ name: 'Escaneos', data: hourBuckets(marks, sc.now, 4) }] },
    chart2: Math.round(efect),
    feed: null,
  };
}

/** Supervisors' rounds. `trails` are GPS points per supervisor name (live radar data). */
export function rondasSupervision(data: MetricsInput, f: Filter, trails: { name: string; points: { lat: number; lng: number; at?: string }[] }[] = []): Subview {
  const sc = scopeOf(data, f);
  const rows = pick(data.rondasSup, sc);
  const dur = rows.map(r => {
    const m = /(\d+)h\s*(\d+)m/.exec(String(r.observaciones || ''));
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    const a = iso(r._at), b = minutesOf(r.horaSalida);
    return a && b != null ? (b - (a.getHours() * 60 + a.getMinutes()) + 1440) % 1440 : null;
  }).filter((m): m is number => m != null);
  const visitadas = sc.unidades.filter(u => rows.some(r => norm(r.cliente).includes(norm(u.nominativo)) || (r.unidad && norm(r.unidad) === norm(u.nominativo))));
  const kms = trails.map(t => ({ name: t.name.split(/\s+/).slice(0, 2).join(' '), km: Math.round(trailKm(t.points.filter(p => inPeriod(iso(p.at), sc.period, sc.now))) * 10) / 10 })).filter(t => t.km > 0);
  const totalKm = kms.reduce((a, b) => a + b.km, 0);
  const cobertura = Math.round(pct(visitadas.length, sc.unidades.length));
  return {
    kpis: [
      { value: rows.length, label: 'Inspecciones Físicas', icon: 'ri-shield-user-line', color: '#6A5AE0' },
      { value: `${Math.round(totalKm * 10) / 10} km`, label: 'Recorridos (GPS)', icon: 'ri-car-line', color: '#6A5AE0' },
      { value: fmtMin(avg(dur)), label: 'Duración Media de Visita', icon: 'ri-timer-line', color: '#16c98d' },
      { value: sc.unidades.length ? fmtPct(cobertura) : '—', label: 'Unidades Supervisadas', icon: 'ri-check-double-line', color: '#6A5AE0' },
    ],
    chart1: kms.length ? { categories: kms.map(k => k.name), series: [{ name: 'Km', data: kms.map(k => k.km) }] } : { categories: ['Sin datos'], series: [{ name: 'Km', data: [0] }] },
    chart2: cobertura,
    feed: null,
  };
}
