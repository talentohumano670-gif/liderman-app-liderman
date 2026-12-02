import { useApp } from '../store/AppStore';
import { usePeople } from '../store/people';
import { C, tint } from '../lib/theme';
import type { Cliente, Unidad } from './B_shared';

const thS = { textAlign: 'left' as const, padding: 8, color: C.soft, fontSize: 10, textTransform: 'uppercase' as const, borderBottom: `1px solid ${C.border}` };
const statCard = { background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 16 };

/** Ecosistema Móvil: phones registered by IMEI on each unidad, who is using them and where. */
export default function Dispositivos() {
  const { state } = useApp();
  const { people } = usePeople();
  const clientes: Cliente[] = state.clientes || [];

  const rows = clientes.flatMap(c => (c.unidades || []).filter((u: Unidad) => u.imei).map((u: Unidad) => {
    const agente = people.find(p => (u.agentesIds || []).includes(p.id) && p.status !== 'offline');
    return { key: `${c.id}-${u.id}`, imei: u.imei as string, clienteNombre: c.nombre as string, unidadNombre: u.nominativo as string, agenteNombre: agente ? agente.name : 'Sin agente en línea', online: !!agente };
  }));
  const enUso = rows.filter(r => r.online).length;

  return (
    <div>
      <h4 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-device-line" style={{ color: C.primary }} />Dispositivos Móviles</h4>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 16, marginBottom: 16 }}>
        <div style={statCard}><div style={{ fontSize: 22, fontWeight: 700 }}>{rows.length}</div><div style={{ fontSize: 11, color: C.soft }}>Celulares Registrados</div></div>
        <div style={statCard}><div style={{ fontSize: 22, fontWeight: 700, color: C.success }}>{enUso}</div><div style={{ fontSize: 11, color: C.soft }}>Activos en Uso Ahora</div></div>
        <div style={statCard}><div style={{ fontSize: 22, fontWeight: 700, color: C.warning }}>{rows.length - enUso}</div><div style={{ fontSize: 11, color: C.soft }}>Sin Agente Asignado</div></div>
      </div>

      <div style={{ ...statCard, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead><tr>{['IMEI', 'Agente Usando', 'Cliente', 'Unidad', 'Estado'].map(h => <th key={h} style={thS}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(d => {
              const color = d.online ? C.success : C.soft;
              return (
                <tr key={d.key} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ padding: '9px 8px', fontFamily: 'monospace' }}>{d.imei}</td>
                  <td style={{ padding: '9px 8px' }}>{d.agenteNombre}</td>
                  <td style={{ padding: '9px 8px' }}>{d.clienteNombre}</td>
                  <td style={{ padding: '9px 8px' }}>{d.unidadNombre}</td>
                  <td style={{ padding: '9px 8px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: tint(color), color }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: color }} />{d.online ? 'En línea' : 'Sin actividad'}
                    </span>
                  </td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={5} style={{ padding: 14, color: C.soft, textAlign: 'center' }}>No hay celulares registrados. Asigne un IMEI al crear una unidad en Clientes y Sedes.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
