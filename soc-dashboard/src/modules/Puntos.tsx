import { useEffect, useState } from 'react';
import { useApp, nextId } from '../store/AppStore';
import { C, tint } from '../lib/theme';
import { api } from '../shared/api';
import type { Cliente, Unidad } from './B_shared';

const VALIDITY_MS = 20 * 60 * 1000;
const sel = { width: '100%', marginTop: 4, padding: '8px 10px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 12, boxSizing: 'border-box' as const };
const thS = { textAlign: 'left' as const, padding: '6px 8px', color: C.soft, fontSize: 10, textTransform: 'uppercase' as const, borderBottom: `1px solid ${C.border}` };

interface TransferCode { id: number; clienteNombre: string; unidadNombre: string; codigo: string; generadoPor: string; creadoEn: number; expiraEn: number }

/** CyberKey: agent transfer codes valid for 20 minutes, issued by the administrator or Liderbot. */
export default function Puntos() {
  const { state, setState } = useApp();
  const clientes: Cliente[] = state.clientes || [];
  const codes: TransferCode[] = state.transferCodes || [];
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const cliente = clientes.find(c => c.id === Number(state.puntoClienteSel));
  const unidades: Unidad[] = cliente?.unidades || [];

  const [genError, setGenError] = useState('');
  // Server mode: codes are issued and validated by the server (20 minutes, single use).
  const generate = async (generadoPor: 'Administrador' | 'Liderbot') => {
    const unidad = unidades.find(u => u.id === Number(state.puntoUnidadSel));
    if (!cliente || !unidad) return;
    setGenError('');
    let codigo = 'TR-' + Math.random().toString(36).slice(2, 7).toUpperCase();
    let t = Date.now();
    let expira = t + VALIDITY_MS;
    if (state.serverMode) {
      try {
        const r = await api<{ code: string; created_at: string; expires_at: string }>('/transfer-codes', { body: { clienteId: cliente.id, unidadId: unidad.id, generadoPor } });
        codigo = r.code;
        // Align the countdown with the server clock.
        const skew = Date.now() - Date.parse(r.created_at);
        t = Date.parse(r.created_at) + skew; expira = Date.parse(r.expires_at) + skew;
      } catch (e) {
        setGenError((e as Error).message);
        return;
      }
    }
    const entry: TransferCode = { id: nextId(codes), clienteNombre: cliente.nombre, unidadNombre: unidad.nominativo, codigo, generadoPor, creadoEn: t, expiraEn: expira };
    setState(s => ({ transferCodes: [entry, ...(s.transferCodes || [])] }));
  };

  return (
    <div>
      <h4 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-keyboard-fill" style={{ color: C.primary }} />Puntos de Control — Código de Traslado de Agente</h4>

      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Generar código de traslado (exclusivo Administrador / Liderbot)</div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label style={{ fontSize: 11, color: C.soft }}>Cliente</label>
            <select value={state.puntoClienteSel || ''} onChange={e => setState({ puntoClienteSel: e.target.value, puntoUnidadSel: '' })} style={sel}>
              <option value="">Seleccionar cliente</option>
              {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label style={{ fontSize: 11, color: C.soft }}>Unidad</label>
            <select value={state.puntoUnidadSel || ''} onChange={e => setState({ puntoUnidadSel: e.target.value })} style={sel}>
              <option value="">Seleccionar unidad</option>
              {unidades.map(u => <option key={u.id} value={u.id}>{u.nominativo}</option>)}
            </select>
          </div>
          <button onClick={() => generate('Administrador')} style={{ padding: '9px 14px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}><i className="ri-shield-user-line" style={{ marginRight: 5 }} />Generar (Admin)</button>
          <button onClick={() => generate('Liderbot')} style={{ padding: '9px 14px', border: 'none', borderRadius: 8, background: C.success, color: '#04231a', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}><i className="ri-robot-2-fill" style={{ marginRight: 5 }} />Generar (Liderbot)</button>
        </div>
        {genError && <div role="alert" style={{ marginTop: 8, fontSize: 11.5, color: C.danger }}>{genError}</div>}
      </div>

      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 16, overflowX: 'auto' }}>
        <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Códigos de traslado emitidos (vigencia 20 min)</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr>{['Código', 'Cliente', 'Unidad', 'Generado Por', 'Vigencia Restante', 'Estado'].map(h => <th key={h} style={thS}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {codes.map(t => {
              const totalSec = Math.max(0, Math.floor((t.expiraEn - now) / 1000));
              const expired = totalSec <= 0;
              const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
              const ss = String(totalSec % 60).padStart(2, '0');
              const estColor = expired ? C.soft : C.success;
              return (
                <tr key={t.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td style={{ padding: 8, fontWeight: 700, letterSpacing: 0.5 }}>{t.codigo}</td>
                  <td style={{ padding: 8 }}>{t.clienteNombre}</td>
                  <td style={{ padding: 8 }}>{t.unidadNombre}</td>
                  <td style={{ padding: 8 }}>{t.generadoPor}</td>
                  <td style={{ padding: 8, fontVariantNumeric: 'tabular-nums', color: expired ? C.soft : totalSec < 120 ? C.warning : C.text }}>{expired ? '00:00' : `${mm}:${ss}`}</td>
                  <td style={{ padding: 8 }}><span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600, background: tint(estColor), color: estColor }}>{expired ? 'Expirado' : 'Vigente'}</span></td>
                </tr>
              );
            })}
            {!codes.length && <tr><td colSpan={6} style={{ padding: 14, color: C.soft, textAlign: 'center' }}>Aún no se han generado códigos.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
