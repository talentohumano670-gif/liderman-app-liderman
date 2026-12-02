import { people } from '../lib/constants';
import { avatarUrl } from '../lib/avatar';
import type { AppState } from '../store/AppStore';

/** Column = [header label, record key]. A key of `foto` is rendered as an image. */
export type Col = [string, string];
export type Rec = Record<string, unknown>;

export interface BitacoraDef {
  key: string; titulo: string; icon: string; color: string; desc: string;
  columns: Col[]; data: Rec[];
}

const OBS: Col = ['Observaciones', 'observaciones'];

/** The ten Biblioteca Digital sub-modules, with explicit report columns (observaciones in all). */
export function buildBitacoras(s: AppState): BitacoraDef[] {
  const personalUnidades: Rec[] = [];
  (s.clientes || []).forEach((c: AppState) => (c.unidades || []).forEach((u: AppState) => (u.agentesIds || []).forEach((aid: number) => {
    const p = people.find(pp => pp.id === aid);
    if (p) personalUnidades.push({ cliente: c.nombre, unidad: u.nominativo, zona: u.zona, agente: p.name, observaciones: 'Asignación vigente' });
  })));

  const asistencia = (s.asistenciaAgentesLog || []).map((r: Rec) => ({
    ...r,
    // Seed photos pointed at a third-party avatar service; render initials locally instead.
    foto: typeof r.foto === 'string' && r.foto.startsWith('data:') ? r.foto : avatarUrl(String(r.nombre || '?'), r.estado === 'Activo' ? '6A5AE0' : '16c98d'),
    observaciones: r.observaciones ?? '',
  }));
  const consignas = (s.consignasLog || []).map((r: Rec) => ({ ...r, observaciones: r.observaciones ?? r.Observaciones ?? '' }));
  const incidencias = (s.incidenciasMovil || []).map((r: Rec) => ({ ...r, observaciones: r.observaciones ?? r.comentario ?? '' }));

  return [
    { key: 'general', titulo: 'Bitácora General', icon: 'ri-book-2-line', color: '#6A5AE0', desc: 'Consolidado de todas las novedades y registros operativos.', data: s.novedades || [],
      columns: [['Estado', 'estado'], ['Fecha', 'fecha'], ['Prioridad', 'prioridad'], ['Asunto', 'asunto'], ['Usuario', 'usuario'], ['Fecha Revisión', 'fechaRevision'], ['Supervisor Revisó', 'supervisorRevision'], ['Fecha Finalizada', 'fechaFinalizada'], ['Finalizado Por', 'finalizadoPor'], ['Tiempo Finalizado', 'tiempoFinalizado'], OBS] },
    { key: 'empleados', titulo: 'Bitácora de Empleados', icon: 'ri-team-line', color: '#6A5AE0', desc: 'Registro de asistencia y actividad de personal de clientes.', data: s.empleadosLog || [],
      columns: [['Fecha Ingreso', 'fechaIngreso'], ['Fecha Salida', 'fechaSalida'], ['Hora Ingreso', 'horaIngreso'], ['Hora Salida', 'horaSalida'], ['Total Horas', 'totalHoras'], ['Empleado', 'empleado'], ['Registrado Por', 'registradoPor'], ['Cliente', 'cliente'], ['Unidad', 'unidad'], OBS] },
    { key: 'vehicular', titulo: 'Bitácora Vehicular', icon: 'ri-truck-line', color: '#f6b93b', desc: 'Ingresos y salidas de vehículos y transportistas.', data: s.vehicularLog || [],
      columns: [['Placa', 'placa'], ['Conductor', 'conductor'], ['Fecha Ingreso', 'fechaIngreso'], ['Fecha Salida', 'fechaSalida'], ['Hora Ingreso', 'horaIngreso'], ['Hora Salida', 'horaSalida'], OBS] },
    { key: 'incidencias', titulo: 'Bitácora de Incidencias', icon: 'ri-error-warning-line', color: '#f1556c', desc: 'Novedades e incidencias reportadas desde el aplicativo móvil por el agente.', data: incidencias,
      columns: [['Fecha Registro (Agente)', 'fecha'], ['Hora', 'hora'], ['Agente', 'agente'], ['Asunto', 'asunto'], ['Categoría', 'categoria'], ['Subcategoría', 'subcategoria'], ['Prioridad', 'prioridad'], ['Departamento', 'departamento'], ['Área', 'area'], ['Fecha Revisión (Supervisor)', 'fechaRevision'], ['Supervisor Revisó', 'supervisorRevision'], ['Fecha Finalizada', 'fechaFinalizada'], ['Finalizado Por (Líder Zonal)', 'finalizadoPor'], ['Tiempo Finalizado', 'tiempoFinalizado'], ['Estado', 'estado'], OBS] },
    { key: 'rondas-sup', titulo: 'Bitácora Rondas Supervisor', icon: 'ri-shield-user-line', color: '#16c98d', desc: 'Marcaciones e inspecciones realizadas por supervisores.', data: s.rondasSup || [],
      columns: [['Fecha / Hora', 'fecha'], ['Supervisor', 'supervisor'], ['Guardia', 'guardia'], ['GPS', 'lat'], ['Cliente', 'cliente'], OBS] },
    { key: 'rondas-agentes', titulo: 'Bitácora Rondas Agentes', icon: 'ri-route-line', color: '#16c98d', desc: 'Rondas de vigilancia ejecutadas por agentes en punto.', data: s.rondas || [],
      columns: [['Fecha', 'fecha'], ['Horario', 'horario'], ['Ronda', 'ronda'], ['Agente', 'agente'], ['Punto', 'punto'], ['Estado', 'estado'], OBS] },
    { key: 'asist-agentes', titulo: 'Bitácora Asistencia Agentes', icon: 'ri-user-star-line', color: '#6A5AE0', desc: 'Ingresos, salidas y turnos cubiertos por agente.', data: asistencia,
      columns: [['Foto', 'foto'], ['Fecha', 'fecha'], ['Hora Ingreso', 'horaIngreso'], ['Hora Salida', 'horaSalida'], ['Tiempo de Labor', 'tiempoLabor'], ['Nombre', 'nombre'], ['Estado', 'estado'], ['Cliente', 'cliente'], ['Unidad', 'unidad'], ['Perfil', 'perfil'], OBS] },
    { key: 'consignas', titulo: 'Consignas', icon: 'ri-file-list-3-line', color: '#6A5AE0', desc: 'Instrucciones entregadas entre agentes, con estado y días de retraso.', data: consignas,
      columns: [['Asunto', 'Asunto'], ['De Quién', 'De Quién'], ['A Quién', 'A Quién'], ['Fecha Recibido', 'Fecha Recibido'], ['Fecha Finalización', 'Fecha Finalización'], ['Agente Entregó', 'Agente Entregó'], ['Agente Receptó', 'Agente Receptó'], ['Estado', 'Estado'], ['Días de Retraso', 'Días de Retraso'], OBS] },
    { key: 'alarmas', titulo: 'Alarmas / Pánico', icon: 'ri-alarm-warning-line', color: '#f1556c', desc: 'Histórico de eventos de pánico y emergencias atendidas.', data: s.eventos || [],
      columns: [['Tipo', 'tipo'], ['Fecha', 'fecha'], ['Estado', 'estado'], ['Usuario', 'usuario'], ['Cliente / Ubicación', 'cliente'], OBS] },
    { key: 'personal-unidades', titulo: 'Personal Asignado a Unidades', icon: 'ri-group-fill', color: '#f6b93b', desc: 'Agentes asignados a cada unidad por cliente y zona.', data: personalUnidades,
      columns: [['Cliente', 'cliente'], ['Unidad', 'unidad'], ['Zona', 'zona'], ['Agente', 'agente'], OBS] },
  ];
}

/** Keys that may hold the record date (dd/mm/yyyy or dd/mm [hh:mm]). */
const DATE_KEYS = ['fecha', 'fechaIngreso', 'Fecha Recibido'];

/** Parse "dd/mm/yyyy" or "dd/mm" (current year assumed) to yyyy-mm-dd; null if absent. */
function recordIso(r: Rec): string | null {
  for (const k of DATE_KEYS) {
    const m = String(r[k] ?? '').match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/);
    if (m) return `${m[3] || new Date().getFullYear()}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

const norm = (v: unknown) => String(v ?? '').toLowerCase();

/** Apply the report filters. Records lacking a field are not excluded by that filter. */
export function filterRecords(data: Rec[], f: { fechaInicio: string; fechaFin: string; clienteNombre: string; unidadNombre: string }): Rec[] {
  return data.filter(r => {
    const iso = recordIso(r);
    if (iso && f.fechaInicio && iso < f.fechaInicio) return false;
    if (iso && f.fechaFin && iso > f.fechaFin) return false;
    if (f.clienteNombre && 'cliente' in r && !norm(r.cliente).includes(norm(f.clienteNombre)) && !norm(f.clienteNombre).includes(norm(r.cliente))) return false;
    if (f.unidadNombre && 'unidad' in r && norm(r.unidad) !== norm(f.unidadNombre)) return false;
    return true;
  });
}
