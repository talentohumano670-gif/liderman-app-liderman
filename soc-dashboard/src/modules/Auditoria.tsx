import type { CSSProperties } from 'react';
import { useApp } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { card } from '../components/ui';

interface AuditEntry { id: number; fecha: string; horaInicio: string; horaFin: string; error: string; resueltoPor: string; estado: string }

const thS: CSSProperties = { textAlign: 'left', padding: 8, color: C.soft, fontSize: 10, textTransform: 'uppercase', borderBottom: `1px solid ${C.border}` };
const tdS: CSSProperties = { padding: '9px 8px' };
const pill = (color: string): CSSProperties => ({ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: tint(color), color });

/** Log Auditoría — platform errors and whether Liderbot or the administrator resolved them. */
export default function Auditoria() {
  const { state } = useApp();
  const rows = (state.auditLog || []) as AuditEntry[];
  return (
    <div>
      <h4 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-file-2-fill" style={{ color: C.primary }} />Log Auditoría</h4>
      <div style={{ ...card, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead><tr>{['Fecha', 'Hora Inicio', 'Hora Fin', 'Error', 'Resuelto Por', 'Estado'].map(h => <th key={h} style={thS}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(a => {
              const byColor = a.resueltoPor === 'Liderbot' ? C.success : a.resueltoPor === 'Administrador' ? C.primary : C.soft;
              return (
                <tr key={a.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td style={tdS}>{a.fecha}</td>
                  <td style={tdS}>{a.horaInicio}</td>
                  <td style={tdS}>{a.horaFin}</td>
                  <td style={tdS}>{a.error}</td>
                  <td style={tdS}><span style={pill(byColor)}>{a.resueltoPor}</span></td>
                  <td style={tdS}><span style={pill(a.estado === 'Resuelto' ? C.success : C.warning)}>{a.estado}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
