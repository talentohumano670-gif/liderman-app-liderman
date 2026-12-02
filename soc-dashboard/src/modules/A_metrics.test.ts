/** Unit tests for the dashboard metrics. Run: npx tsx --test src/modules/A_metrics.test.ts */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from './A_metrics';

const NOW = new Date(2026, 11, 2, 15, 0); // 2 Dec 2026 15:00 local
const today = (h: number, m = 0) => new Date(2026, 11, 2, h, m).toISOString();

const clientes = [
  { id: 1, nombre: 'Cisco Systems Ecuador', unidades: [{ id: 1, nominativo: 'Data Center Principal', zona: 'Zona Norte', agentesIds: [1, 4], puntosRonda: [{ id: 1, nombre: 'Garita', veces: 2 }, { id: 2, nombre: 'Bodega' }] }] },
  { id: 2, nombre: 'Climas del Guayas', unidades: [{ id: 2, nominativo: 'Azotea / Chiller', zona: 'Zona Sur', agentesIds: [5], puntosRonda: [] }] },
];

test('parses es-EC dates, times and ISO capture times', () => {
  assert.equal(M.parseEsDate('21/08/2026', NOW)?.getDate(), 21);
  assert.equal(M.parseEsDate('21/08/2026 10:15', NOW)?.getHours(), 10);
  assert.equal(M.parseEsDate('20/08 22:05', NOW)?.getFullYear(), 2026);
  assert.equal(M.parseEsDate('31/12 10:00', NOW)?.getFullYear(), 2025, 'future dd/mm belongs to last year');
  assert.equal(M.parseEsDate('13:15', NOW), null, 'time only is undated');
  assert.equal(M.minutesOf('—'), null);
  assert.equal(M.recordHour({ fecha: '13:15' }, NOW), 13);
  assert.equal(M.recordDate({ _at: today(9), fecha: '01/01/2020' }, NOW)?.getHours(), 9, '_at wins');
});

test('period filter keeps undated rows and drops old dated ones', () => {
  assert.equal(M.inPeriod(null, 'hoy', NOW), true);
  assert.equal(M.inPeriod(new Date(2026, 11, 2, 8), 'hoy', NOW), true);
  assert.equal(M.inPeriod(new Date(2026, 11, 1, 8), 'hoy', NOW), false);
  assert.equal(M.inPeriod(new Date(2026, 10, 27), '7d', NOW), true);
  assert.equal(M.inPeriod(new Date(2026, 10, 20), '7d', NOW), false);
  assert.equal(M.inPeriod(new Date(2020, 0, 1), 'todo', NOW), true);
});

test('command center: people inside, shift counts, incidents without double counting', () => {
  const data: M.MetricsInput = {
    clientes,
    bitacoras: [{ fecha: '13:15', visitante: 'A', cliente: 'Data Center Principal' }, { _uuid: 'v1', _at: today(10), estado: 'Salida Registrada', cliente: 'Data Center Principal' }, { _uuid: 'v2', _at: today(11), estado: 'En Sede', cliente: 'Azotea / Chiller' }],
    empleadosLog: [{ fechaIngreso: '02/12/2026', horaIngreso: '06:00', horaSalida: '—', cliente: 'Cisco Systems Ecuador' }, { fechaIngreso: '01/12/2026', horaIngreso: '06:00', horaSalida: '14:00', cliente: 'Cisco Systems Ecuador' }],
    vehicularLog: [{ placa: 'X', horaSalida: '—', cliente: 'Climas del Guayas' }],
    asistenciaAgentesLog: [{ nombre: 'Luis', estado: 'Activo', perfil: 'Agente', cliente: 'Cisco Systems Ecuador' }, { nombre: 'Ana', estado: 'Activo', perfil: 'Supervisor' }, { nombre: 'Old', estado: 'Turno Finalizado', perfil: 'Agente' }],
    incidenciasMovil: [{ _uuid: 'i1', _at: today(9), prioridad: 'Alta', categoria: 'Seguridad' }],
    novedades: [{ _uuid: 'i1', prioridad: 'ALTA', fecha: '02/12 09:00' }, { prioridad: 'BAJA', fecha: '01/12 08:00' }],
    eventos: [{ estado: 'VIGENTE' }, { estado: 'ATENDIDO' }],
  };
  const k = M.commandCenter(data, { now: NOW, presence: [{ name: 'Jorge', perfil: 'Líder Zonal', activo: true }, { name: 'Ana', perfil: 'Supervisor', activo: true }] });
  assert.equal(k.personalDentro, 4); // 2 visitas dentro (seed + En Sede) + 1 empleado + 1 vehículo
  assert.deepEqual(k.dentro, { visitas: 2, empleados: 1, vehiculos: 1 });
  assert.equal(k.agentesEnTurno, 1);
  assert.equal(k.supervisoresActivos, 2, 'Ana counted once (attendance + presence), Jorge by presence');
  assert.deepEqual(k.incidencias, { alta: 1, media: 0, baja: 1, total: 2 });
  assert.equal(k.alarmasVigentes, 1);
  const cisco = M.commandCenter(data, { now: NOW, clienteId: 1 });
  assert.equal(cisco.dentro.vehiculos, 0);
  assert.equal(cisco.dentro.visitas, 1);
  const dated = M.commandCenter(data, { now: NOW, desde: '2026-12-02', hasta: '2026-12-02' });
  assert.equal(dated.bitacora.empleados, 1);
});

test('visitantes: stay time, ID %, feed', () => {
  const v = M.visitantes({ clientes, bitacoras: [
    { _at: today(9), fecha: '09:00', horaSalida: '10:30', cedula: '09', area: 'TI', estado: 'Salida Registrada' },
    { _at: today(11), fecha: '11:00', horaSalida: '—', cedula: '', area: 'TI', estado: 'En Sede' },
  ] }, { period: 'hoy', now: NOW });
  assert.equal(v.kpis[0].value, 2);
  assert.equal(v.kpis[1].value, 1);
  assert.equal(v.kpis[2].value, '1h 30m');
  assert.equal(v.kpis[3].value, '50%');
  assert.equal(v.feed!.rows.length, 2);
});

test('vehicular: time in yard and weekly flow', () => {
  const v = M.vehicular({ clientes, vehicularLog: [
    { placa: 'A', fechaIngreso: '02/12/2026', horaIngreso: '08:00', fechaSalida: '02/12/2026', horaSalida: '08:45', empresa: 'X' },
    { placa: 'B', fechaIngreso: '01/12/2026', horaIngreso: '08:00', fechaSalida: '—', horaSalida: '—', empresa: 'X' },
  ] }, { period: '7d', now: NOW });
  assert.equal(v.kpis[0].value, 2);
  assert.equal(v.kpis[1].value, 1);
  assert.equal(v.kpis[3].value, '45 min');
  const flow = v.chart1 as M.Series;
  assert.deepEqual(flow.series[0].data.slice(-2), [1, 1]);
  assert.deepEqual(flow.series[1].data.slice(-1), [1]);
});

test('incidencias: response time and SLA', () => {
  const v = M.incidenciasView({ incidenciasMovil: [
    { _at: today(9), fechaRevision: '02/12/2026 09:10', prioridad: 'Alta', categoria: 'A', estado: 'Finalizado' },
    { _at: today(10), fechaRevision: '02/12/2026 10:30', prioridad: 'Media', categoria: 'A', estado: 'En Revisión' },
    { _at: today(11), prioridad: 'Baja', categoria: 'B', estado: 'Activo' },
  ] }, { period: 'hoy', now: NOW });
  assert.equal(v.kpis[0].value, 3);
  assert.equal(v.kpis[2].value, '20 min');
  assert.equal(v.kpis[3].value, '33.3%');
  assert.equal(v.chart2, 50);
});

test('rondas: planned = puntos × veces × days, omissions, no double count of phone marks', () => {
  const v = M.rondasAgentes({ clientes, rondas: [{ _uuid: 'r1', _at: today(8), unidad: 'Data Center Principal', estado: 'FINALIZADA' }, { _uuid: 'r2', _at: today(12), unidad: 'Data Center Principal', estado: 'FUERA DE HORARIO' }], checkIn: [{ _uuid: 'r1', fecha: '08:00' }, { _uuid: 'r2', fecha: '12:00' }] }, { period: 'hoy', now: NOW });
  assert.equal(v.kpis[0].value, 3);
  assert.equal(v.kpis[1].value, 2);
  assert.equal(v.kpis[2].value, 1);
  assert.equal(v.kpis[3].value, 1);
  assert.equal((v.chart1 as M.Series).series[0].data.reduce((a, b) => a + b, 0), 2);
  assert.equal(v.chart2, 67);
});

test('asistencia agentes: coverage and uncovered posts', () => {
  const v = M.asistenciaAgentes({ clientes, asistenciaAgentesLog: [{ _at: today(6, 5), horaIngreso: '06:05', estado: 'Activo', nombre: 'Luis', perfil: 'Agente', unidad: 'Data Center Principal' }] }, { period: 'hoy', now: NOW });
  assert.equal(v.kpis[0].value, '50%');
  assert.equal(v.kpis[1].value, 1);
  assert.equal(v.kpis[2].value, '100%');
  assert.equal(v.kpis[3].value, 1);
});

test('supervision: GPS km and visit duration', () => {
  const v = M.rondasSupervision({ clientes, rondasSup: [{ _at: today(9), cliente: 'Cisco Systems Ecuador - Data Center Principal', observaciones: 'Visita de 0h 45m' }] }, { period: 'hoy', now: NOW },
    [{ name: 'Ana Bravo', points: [{ lat: -2.17, lng: -79.9, at: today(8) }, { lat: -2.18, lng: -79.9, at: today(9) }] }]);
  assert.equal(v.kpis[0].value, 1);
  assert.equal(v.kpis[1].value, '1.1 km');
  assert.equal(v.kpis[2].value, '45 min');
  assert.equal(v.kpis[3].value, '50%');
});

test('empty data never yields NaN', () => {
  const f: M.Filter = { period: '30d', now: NOW };
  const all = [M.resumen({}, f), M.visitantes({}, f), M.vehicular({}, f), M.incidenciasView({}, f), M.asistenciaAgentes({}, f), M.asistenciaPersonal({}, f), M.rondasAgentes({}, f), M.rondasSupervision({}, f), M.commandCenter({}, { now: NOW })];
  const nums: unknown[] = [];
  JSON.stringify(all, (_k, v) => { if (typeof v === 'number') nums.push(v); return v; });
  assert.ok(nums.every(n => Number.isFinite(n)), 'all numbers finite');
  assert.ok(!JSON.stringify(all).includes('NaN'));
});
