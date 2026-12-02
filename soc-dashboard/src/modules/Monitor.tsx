import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useApp } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { card, input, th } from '../components/ui';
import { usePeople } from '../store/people';
import { commandCenter } from './A_metrics';
import type { MetricsInput } from './A_metrics';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Cell = { text: ReactNode; color?: string };

const tabDefs: { key: string; icon: string; label: string; color: string; data: string; cols: string[]; row: (r: Row) => Cell[] }[] = [
  { key: 'alarmas', icon: 'ri-alarm-warning-line', label: 'Alarmas', color: C.danger, data: 'eventos', cols: ['Tipo', 'Fecha', 'Estado', 'Usuario', 'Cliente / Ubicación'],
    row: r => [{ text: r.tipo, color: r.tipoColor }, { text: r.fecha }, { text: r.estado, color: r.estColor }, { text: r.usuario }, { text: r.cliente }] },
  { key: 'turnos', icon: 'ri-time-line', label: 'Turnos', color: C.primary, data: 'turnos', cols: ['Ingreso', 'Salida', 'Usuario', 'Perfil', 'Cliente', 'Estado'],
    row: r => [{ text: r.ingreso }, { text: r.salida }, { text: r.usuario }, { text: r.perfil || 'Agente' }, { text: r.cliente }, { text: r.estado, color: r.estColor }] },
  { key: 'incidencias', icon: 'ri-error-warning-line', label: 'Incidencias', color: C.warning, data: 'novedades', cols: ['Estado', 'Fecha Registro', 'Prioridad', 'Asunto', 'Registrado Por', 'Fecha Revisión', 'Supervisor Revisó', 'Fecha Finalizada', 'Finalizado Por', 'Tiempo Finalizado'],
    row: r => [{ text: r.estado, color: r.estColor }, { text: r.fecha }, { text: r.prioridad, color: r.prColor }, { text: r.asunto }, { text: r.usuario }, { text: r.fechaRevision || '—' }, { text: r.supervisorRevision || '—' }, { text: r.fechaFinalizada || '—' }, { text: r.finalizadoPor || '—' }, { text: r.tiempoFinalizado || '—' }] },
  { key: 'rondas-sup', icon: 'ri-shield-user-line', label: 'Rondas Supervisores', color: C.success, data: 'rondasSup', cols: ['Fecha / Hora', 'Supervisor', 'Guardia', 'GPS', 'Cliente'],
    row: r => [{ text: r.fecha }, { text: r.supervisor }, { text: r.guardia }, { text: r.lat }, { text: r.cliente }] },
  { key: 'rondas', icon: 'ri-route-line', label: 'Rondas Agentes', color: C.primary, data: 'rondas', cols: ['Fecha', 'Horario', 'Ronda', 'Agente', 'Punto', 'Estado'],
    row: r => [{ text: r.fecha }, { text: r.horario }, { text: r.ronda }, { text: r.agente }, { text: r.punto }, { text: r.estado, color: r.estColor }] },
  { key: 'bitacora', icon: 'ri-book-2-line', label: 'Bitácoras', color: C.primary, data: 'bitacoras', cols: ['Fecha', 'Registrador', 'Visitante', 'Empresa', 'Cliente'],
    row: r => [{ text: r.fecha }, { text: r.registrador }, { text: r.visitante }, { text: r.empresa }, { text: r.cliente }] },
];

/** Extract a comparable MMDD number from a 'dd/mm' or 'dd/mm/yyyy' prefix; null when the row has no date. */
const rowMonthDay = (v: unknown): number | null => {
  const m = /^(\d{1,2})\/(\d{1,2})/.exec(String(v ?? ''));
  return m ? Number(m[2]) * 100 + Number(m[1]) : null;
};
const isoMonthDay = (iso: string) => { const [, mm, dd] = iso.split('-'); return Number(mm) * 100 + Number(dd); };

const kpiCard: CSSProperties = { ...card };
const kpiTitle: CSSProperties = { fontSize: 12, color: C.soft, marginBottom: 10 };

/** Command Center: KPI cards, filters and tabbed live tables. */
export default function Monitor() {
  const { state: s, setState } = useApp();
  const f = s.monitorFiltro || { clienteId: '', fechaInicio: '', fechaFin: '', busqueda: '' };
  const setFiltro = (field: string, value: string) => setState(st => ({ monitorFiltro: { ...st.monitorFiltro, [field]: value } }));

  const { people } = usePeople();
  // Live counters from the logs; registered counters honor the cliente / fecha filters below.
  const k = useMemo(() => commandCenter(s as MetricsInput, {
    clienteId: f.clienteId, desde: f.fechaInicio, hasta: f.fechaFin,
    presence: people.map(p => ({ name: p.name, perfil: p.perfil, activo: p.activo })),
  }), [s, f.clienteId, f.fechaInicio, f.fechaFin, people]);
  const personalDentro = k.personalDentro;

  const activeDef = tabDefs.find(t => t.key === s.monitorTab);
  const busq = String(f.busqueda || '').trim().toLowerCase();
  const clienteNombre = f.clienteId ? (s.clientes || []).find((c: Row) => c.id === Number(f.clienteId))?.nombre : undefined;
  const rows: Row[] = activeDef ? (s[activeDef.data] || []).filter((r: Row) => {
    const vals = Object.values(r);
    if (busq && !vals.some(v => String(v).toLowerCase().includes(busq))) return false;
    if (clienteNombre && !vals.some(v => String(v).includes(clienteNombre))) return false;
    if (f.fechaInicio || f.fechaFin) {
      const md = rowMonthDay(r.fecha);
      if (md !== null) {
        if (f.fechaInicio && md < isoMonthDay(f.fechaInicio)) return false;
        if (f.fechaFin && md > isoMonthDay(f.fechaFin)) return false;
      }
    }
    return true;
  }) : [];

  return (
    <div>
      <h4 style={{ margin: '0 0 18px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-shield-keyhole-line" style={{ color: C.primary }} />Centro de Monitoreo de Eventos y Operaciones</h4>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 16, marginBottom: 22 }}>
        <div style={kpiCard}>
          <div style={kpiTitle}><i className="ri-team-line" style={{ marginRight: 6 }} />Agentes y Supervisores</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}><span style={{ fontSize: 22, fontWeight: 700 }}>{k.agentesEnTurno}</span><span style={{ fontSize: 11, color: C.soft }}>Agentes en Turno</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ fontSize: 22, fontWeight: 700, color: C.primary }}>{k.supervisoresActivos}</span><span style={{ fontSize: 11, color: C.soft }}>Supervisores Activos</span></div>
        </div>
        <div style={kpiCard}>
          <div style={kpiTitle}><i className="ri-alarm-warning-line" style={{ marginRight: 6 }} />Incidencias Registradas</div>
          <div style={{ display: 'flex', gap: 14 }}>
            {([[k.incidencias.alta, 'Alta', C.danger], [k.incidencias.media, 'Media', C.warning], [k.incidencias.baja, 'Baja', C.success], [k.incidencias.total, 'Total', C.primary]] as const).map(([n, l, c]) => (
              <div key={l}><span style={{ color: c, fontWeight: 700, fontSize: 16 }}>{n}</span><div style={{ fontSize: 10, color: C.soft }}>{l}</div></div>
            ))}
          </div>
          {k.alarmasVigentes > 0 && <div style={{ marginTop: 10, fontSize: 11, color: C.danger, fontWeight: 700 }}><i className="ri-alarm-warning-fill" style={{ marginRight: 4 }} />{k.alarmasVigentes} alarma{k.alarmasVigentes > 1 ? 's' : ''} vigente{k.alarmasVigentes > 1 ? 's' : ''}</div>}
        </div>
        <div style={kpiCard}>
          <div style={kpiTitle}><i className="ri-building-4-line" style={{ marginRight: 6 }} />Personal Dentro de Instalaciones</div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '6px 0' }}>
            <span style={{ fontSize: 42, fontWeight: 800, color: C.success, lineHeight: 1 }}>{personalDentro}</span>
            <span style={{ fontSize: 11.5, color: C.soft, marginTop: 6 }}>personas sin registrar salida</span>
            <span style={{ fontSize: 10, color: C.soft, marginTop: 4 }}>{k.dentro.visitas} visitas · {k.dentro.empleados} empleados · {k.dentro.vehiculos} vehículos</span>
          </div>
        </div>
        <div style={kpiCard}>
          <div style={kpiTitle}><i className="ri-book-read-line" style={{ marginRight: 6 }} />Bitácora Digital</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, textAlign: 'center' }}>
            {([[k.bitacora.total, 'Total', C.success], [k.bitacora.visitantes, 'Visitantes', C.warning], [k.bitacora.empleados, 'Empleados', C.danger], [k.bitacora.transportistas, 'Transportistas', C.primary]] as const).map(([n, l, c]) => (
              <div key={l}><div style={{ color: c, fontWeight: 700 }}>{n}</div><div style={{ fontSize: 10, color: C.soft }}>{l}</div></div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap', ...card, padding: '12px 16px', marginBottom: 16 }}>
        <select value={f.clienteId} onChange={e => setFiltro('clienteId', e.target.value)} style={{ ...input, minWidth: 180 }} aria-label="Cliente">
          <option value="">Todos los clientes</option>
          {(s.clientes || []).map((c: Row) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <input type="date" value={f.fechaInicio} onChange={e => setFiltro('fechaInicio', e.target.value)} style={input} aria-label="Fecha inicio" />
        <input type="date" value={f.fechaFin} onChange={e => setFiltro('fechaFin', e.target.value)} style={input} aria-label="Fecha fin" />
        <input value={f.busqueda} onChange={e => setFiltro('busqueda', e.target.value)} placeholder="Buscar usuario, cliente, asunto..." style={{ ...input, flex: 1, minWidth: 200 }} />
      </div>

      <div style={{ display: 'flex', gap: 6, borderBottom: `1px solid ${C.border}`, marginBottom: 16, flexWrap: 'wrap' }}>
        {tabDefs.map(t => {
          const active = s.monitorTab === t.key;
          return (
            <button key={t.key} onClick={() => setState({ monitorTab: t.key })} style={{ padding: '9px 14px', border: 'none', borderBottom: `2px solid ${active ? C.primary : 'transparent'}`, background: 'transparent', color: active ? C.text : C.soft, fontSize: 12.5, fontWeight: active ? 700 : 400, cursor: 'pointer' }}>
              <i className={t.icon} style={{ marginRight: 6 }} />{t.label}
              <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 10, fontSize: 10, background: tint(t.color), color: t.color }}>{(s[t.data] || []).length}</span>
            </button>
          );
        })}
      </div>

      <div style={{ ...card, overflowX: 'auto' }}>
        {activeDef && (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr>{activeDef.cols.map(c => <th key={c} style={th}>{c}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} style={{ borderBottom: `1px solid ${C.border}` }}>
                  {activeDef.row(r).map((cell, j) => (
                    <td key={j} style={{ padding: '9px 10px' }}>
                      {cell.color
                        ? <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: tint(cell.color), color: cell.color }}>{cell.text}</span>
                        : <span>{cell.text}</span>}
                    </td>
                  ))}
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={activeDef.cols.length} style={{ padding: '14px 10px', color: C.soft, textAlign: 'center', fontSize: 12 }}>Sin registros para los filtros seleccionados</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
