import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../store/AppStore';
import { api } from '../shared/api';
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
      {state.serverMode && <SesionesActivas readOnly={!!state.readOnly} />}
    </div>
  );
}

interface Sesion { id: string; nombres: string; perfil: string; device_label: string | null; canal: string; ip: string | null; created_at: string; last_used: string }
const fmt = (iso: string) => new Date(iso).toLocaleString('es-EC', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Guayaquil' });

/** Open sessions per device with remote close (proforma: "cierre remoto de sesiones"). */
function SesionesActivas({ readOnly }: { readOnly: boolean }) {
  const [rows, setRows] = useState<Sesion[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (readOnly) return;
    api<Sesion[]>('/sessions').then(setRows).catch(e => setError((e as Error).message));
  }, [readOnly]);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const revoke = async (s: Sesion) => {
    if (!confirm(`¿Cerrar la sesión de ${s.nombres} en "${s.device_label || s.canal}"? Deberá ingresar nuevamente.`)) return;
    try { await api(`/sessions/${s.id}/revoke`, { body: {} }); load(); } catch (e) { setError((e as Error).message); }
  };
  if (readOnly) return null;
  return (
    <div style={{ ...statCard, marginTop: 16, overflowX: 'auto' }}>
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-shield-keyhole-line" style={{ color: C.primary }} />Sesiones abiertas por dispositivo</div>
      {error && <div role="alert" style={{ color: C.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
        <thead><tr>{['Usuario', 'Perfil', 'Dispositivo', 'Inicio', 'Última actividad', ''].map(h => <th key={h} style={thS}>{h}</th>)}</tr></thead>
        <tbody>
          {(rows || []).map(s => (
            <tr key={s.id} style={{ borderBottom: `1px solid ${C.border}` }}>
              <td style={{ padding: '9px 8px', fontWeight: 600 }}>{s.nombres}</td>
              <td style={{ padding: '9px 8px' }}>{s.perfil}</td>
              <td style={{ padding: '9px 8px' }}><i className={s.canal === 'app' ? 'ri-smartphone-line' : 'ri-computer-line'} style={{ marginRight: 6, color: C.soft }} />{s.device_label || s.canal}</td>
              <td style={{ padding: '9px 8px' }}>{fmt(s.created_at)}</td>
              <td style={{ padding: '9px 8px' }}>{fmt(s.last_used)}</td>
              <td style={{ padding: '9px 8px', textAlign: 'right' }}>
                <button onClick={() => revoke(s)} style={{ padding: '5px 10px', border: `1px solid ${C.danger}`, borderRadius: 6, background: 'transparent', color: C.danger, fontSize: 11, fontWeight: 700, cursor: 'pointer' }}><i className="ri-logout-box-r-line" style={{ marginRight: 4 }} />Cerrar sesión</button>
              </td>
            </tr>
          ))}
          {rows && !rows.length && <tr><td colSpan={6} style={{ padding: 14, color: C.soft, textAlign: 'center' }}>No hay sesiones abiertas.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
