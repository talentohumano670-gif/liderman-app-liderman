import { useState } from 'react';
import { useApp } from '../store/AppStore';
import { useQr } from '../components/QrModal';
import { C, tint } from '../lib/theme';
import { fieldInput, mapUnidad, nextPuntoId, puntoQr } from './B_shared';
import type { Cliente, Unidad, PuntoRonda } from './B_shared';

const emptyForm = { clienteId: '', unidadId: '', nombre: '', lat: '', lng: '', horario: '', tipoObligatorio: true, veces: '1' };
const lbl = { fontSize: 11, color: C.soft };

/** Marcaciones de Rondas: QR check-in points per cliente/unidad with schedule and type. */
export default function Marcaciones() {
  const { state, setState } = useApp();
  const openQr = useQr();
  const clientes: Cliente[] = state.clientes || [];
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(emptyForm);
  const [error, setError] = useState('');

  const set = (patch: Partial<typeof emptyForm>) => { setF(prev => ({ ...prev, ...patch })); setError(''); };
  const unidadesDisp: Unidad[] = clientes.find(c => c.id === Number(f.clienteId))?.unidades || [];

  const save = () => {
    if (!f.clienteId || !f.unidadId || !f.nombre.trim() || !f.lat || !f.lng || (f.tipoObligatorio && !f.horario)) {
      setError('Complete cliente, unidad, nombre, coordenadas' + (f.tipoObligatorio ? ' y horario.' : '.'));
      return;
    }
    const horario = f.tipoObligatorio ? f.horario : 'Libre';
    const nuevo = { id: nextPuntoId(clientes), nombre: f.nombre.trim(), lat: f.lat, lng: f.lng, horario, hora: horario, tipo: f.tipoObligatorio ? 'Obligatorio' : 'Aleatorio', veces: Math.max(1, Number(f.veces) || 1) };
    setState(s => ({ clientes: mapUnidad(s.clientes, Number(f.clienteId), Number(f.unidadId), u => ({ ...u, puntosRonda: [...(u.puntosRonda || []), nuevo] })) }));
    setOpen(false);
  };
  const remove = (cid: number, uid: number, pid: number) =>
    setState(s => ({ clientes: mapUnidad(s.clientes, cid, uid, u => ({ ...u, puntosRonda: (u.puntosRonda || []).filter((p: PuntoRonda) => p.id !== pid) })) }));

  const groups = clientes.flatMap(c => (c.unidades || []).filter((u: Unidad) => u.puntosRonda?.length).map((u: Unidad) => ({ c, u })));

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-map-pin-time-line" style={{ color: C.success }} />Marcaciones de Rondas</h4>
        <button onClick={() => { setF(emptyForm); setError(''); setOpen(true); }} style={{ padding: '9px 16px', border: 'none', borderRadius: 8, background: C.success, color: '#04231a', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}><i className="ri-add-line" style={{ marginRight: 4 }} />Crear Punto</button>
      </div>
      <p style={{ margin: '0 0 16px', fontSize: 12, color: C.soft, maxWidth: 560 }}>Puntos de marcación configurados por cliente y unidad. Cada punto aparece automáticamente en el aplicativo móvil del agente asignado a esa unidad.</p>

      {groups.map(({ c, u }) => (
        <div key={`${c.id}-${u.id}`} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>{c.nombre} <span style={{ color: C.soft, fontWeight: 400 }}>— {u.nominativo}</span></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(230px,1fr))', gap: 10 }}>
            {u.puntosRonda.map((pt: PuntoRonda) => {
              const tipo = pt.tipo || 'Obligatorio';
              const tc = tipo === 'Obligatorio' ? C.danger : C.warning;
              return (
                <div key={pt.id} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 6, gap: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700 }}>{pt.nombre}</span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <i className="ri-qr-code-line" title="Ver QR" onClick={() => openQr(puntoQr(pt, u, c))} style={{ color: C.primary, cursor: 'pointer', fontSize: 14 }} />
                      <i className="ri-delete-bin-line" title="Eliminar" onClick={() => remove(c.id, u.id, pt.id)} style={{ color: C.soft, cursor: 'pointer', fontSize: 13 }} />
                    </div>
                  </div>
                  <div style={{ fontSize: 10.5, color: C.soft, marginBottom: 3 }}><i className="ri-map-pin-2-line" style={{ marginRight: 4 }} />{pt.lat}, {pt.lng}</div>
                  <div style={{ fontSize: 10.5, color: C.soft, marginBottom: 6 }}><i className="ri-time-line" style={{ marginRight: 4 }} />{pt.horario || pt.hora}</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 700, background: tint(tc), color: tc }}>{tipo}</span>
                    <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, background: C.border, color: C.soft }}>{pt.veces || 1}x por turno</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {!groups.length && <div style={{ textAlign: 'center', padding: 40, color: C.dim, fontSize: 12.5 }}>No hay puntos de ronda configurados.</div>}

      {open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 380, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Nuevo Punto de Ronda</div>
              <i className="ri-close-line" onClick={() => setOpen(false)} style={{ cursor: 'pointer', fontSize: 18, color: C.soft }} />
            </div>
            <label style={lbl}>Cliente</label>
            <select value={f.clienteId} onChange={e => set({ clienteId: e.target.value, unidadId: '' })} style={fieldInput(C.card)}>
              <option value="">Seleccionar cliente</option>
              {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
            <label style={lbl}>Unidad</label>
            <select value={f.unidadId} onChange={e => set({ unidadId: e.target.value })} style={fieldInput(C.card)}>
              <option value="">Seleccionar unidad</option>
              {unidadesDisp.map(u => <option key={u.id} value={u.id}>{u.nominativo}</option>)}
            </select>
            <label style={lbl}>Nombre del Punto</label>
            <input value={f.nombre} onChange={e => set({ nombre: e.target.value })} style={fieldInput(C.card)} />
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ flex: 1 }}><label style={lbl}>Latitud</label><input value={f.lat} onChange={e => set({ lat: e.target.value })} style={fieldInput(C.card)} /></div>
              <div style={{ flex: 1 }}><label style={lbl}>Longitud</label><input value={f.lng} onChange={e => set({ lng: e.target.value })} style={fieldInput(C.card)} /></div>
            </div>
            <label style={lbl}>Horario de Marcación</label>
            <input type="time" value={f.horario} disabled={!f.tipoObligatorio} onChange={e => set({ horario: e.target.value })} style={{ ...fieldInput(C.card), opacity: f.tipoObligatorio ? 1 : 0.5 }} />
            <label style={lbl}>Tipo de Marcación</label>
            <div style={{ display: 'flex', gap: 14, margin: '6px 0 12px', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}><input type="radio" name="tipoMarc" checked={f.tipoObligatorio} onChange={() => set({ tipoObligatorio: true })} />Obligatorio (horario fijo)</label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}><input type="radio" name="tipoMarc" checked={!f.tipoObligatorio} onChange={() => set({ tipoObligatorio: false })} />Aleatorio (libre)</label>
            </div>
            <label style={lbl}>Cantidad de Veces a Marcar por Turno</label>
            <input type="number" min={1} value={f.veces} onChange={e => set({ veces: e.target.value })} style={{ ...fieldInput(C.card), marginBottom: 16 }} />
            {error && <div style={{ fontSize: 11, color: C.danger, marginBottom: 10 }}>{error}</div>}
            <button onClick={save} style={{ width: '100%', padding: 11, border: 'none', borderRadius: 8, background: C.success, color: '#04231a', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Crear Punto</button>
          </div>
        </div>
      )}
    </div>
  );
}
