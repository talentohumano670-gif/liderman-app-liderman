import { useState } from 'react';
import { useApp, nextId } from '../store/AppStore';
import { useQr } from '../components/QrModal';
import { Modal, btnPrimary, label } from '../components/ui';
import { avatarUrl } from '../lib/avatar';
import { useZonas } from '../store/zonas';
import type { Person } from '../lib/constants';
import { usePeople } from '../store/people';
import { fileToDataUrl } from '../lib/files';
import { C, tint } from '../lib/theme';
import { ClienteLogo, fieldInput, mapUnidad, nextPuntoId, puntoQr, rondaQr, zonalQr } from './B_shared';
import type { Cliente, Unidad } from './B_shared';

const emptyPunto = { nombre: '', lat: '', lng: '', hora: '' };
const emptyUnidad = { nominativo: '', lat: '', lng: '', zona: '', responsable: '', agentesIds: [] as number[], imei: '' };
const smallInput = { padding: '6px 7px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontSize: 10.5, boxSizing: 'border-box' as const };
const btnCancel = { padding: '8px 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12, cursor: 'pointer' };
const btnSave = { padding: '8px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' };

/** Socios Estratégicos: client grid → client detail with unidades, puntos de ronda and QR codes. */
export default function Clientes() {
  const { state, setState } = useApp();
  const { people } = usePeople();
  const { zonas, byName } = useZonas();
  const openQr = useQr();
  const clientes: Cliente[] = state.clientes || [];
  const search: string = state.clienteSearch || '';
  const puntoForms: Record<number, typeof emptyPunto> = state.puntoForms || {};

  const [clienteModal, setClienteModal] = useState(false);
  const [clienteForm, setClienteForm] = useState({ nombre: '', lat: '', lng: '', logo: '', zona: '' });
  const [formError, setFormError] = useState('');
  const [unidadModalFor, setUnidadModalFor] = useState<number | null>(null);
  const [unidadForm, setUnidadForm] = useState(emptyUnidad);
  const [agentesView, setAgentesView] = useState<{ clienteId: number; unidadId: number } | null>(null);

  const active = clientes.find(c => c.id === state.activeClienteId);

  const saveCliente = () => {
    if (!clienteForm.nombre.trim()) { setFormError('Escriba el nombre del cliente.'); return; }
    if (!clienteForm.zona) { setFormError('Seleccione la zona a la que pertenece el cliente.'); return; }
    const z = byName(clienteForm.zona);
    const nuevo = { id: nextId(clientes), nombre: clienteForm.nombre.trim(), lat: clienteForm.lat || '—', lng: clienteForm.lng || '—', logo: clienteForm.logo, zona: clienteForm.zona, responsable: z?.responsable || '', unidades: [] };
    setState(s => ({ clientes: [...s.clientes, nuevo], expandedClienteIds: [...(s.expandedClienteIds || []), nuevo.id] }));
    setClienteModal(false); setFormError('');
  };

  const saveUnidad = () => {
    if (!unidadForm.nominativo.trim() || unidadModalFor == null) { setFormError('Escriba el nominativo de la unidad.'); return; }
    if (!unidadForm.zona) { setFormError('Seleccione la zona de la unidad.'); return; }
    const allUnidades = clientes.flatMap(c => c.unidades || []);
    const nueva = { id: nextId(allUnidades), nominativo: unidadForm.nominativo.trim(), lat: unidadForm.lat || '—', lng: unidadForm.lng || '—', zona: unidadForm.zona, responsable: byName(unidadForm.zona)?.responsable || '', agentesIds: unidadForm.agentesIds, imei: unidadForm.imei.trim() };
    const cid = unidadModalFor;
    setState(s => ({ clientes: s.clientes.map((c: Cliente) => c.id === cid ? { ...c, unidades: [...c.unidades, nueva] } : c) }));
    setUnidadModalFor(null); setFormError('');
  };

  const setPuntoField = (uid: number, field: keyof typeof emptyPunto, value: string) =>
    setState(s => ({ puntoForms: { ...s.puntoForms, [uid]: { ...emptyPunto, ...(s.puntoForms || {})[uid], [field]: value } } }));

  const addPunto = (c: Cliente, u: Unidad) => {
    const f = { ...emptyPunto, ...puntoForms[u.id] };
    if (!f.nombre.trim() || !f.lat || !f.lng || !f.hora) return;
    const nuevo = { id: nextPuntoId(clientes), nombre: f.nombre.trim(), lat: f.lat, lng: f.lng, hora: f.hora, horario: f.hora, tipo: 'Obligatorio', veces: 1 };
    setState(s => ({
      clientes: mapUnidad(s.clientes, c.id, u.id, x => ({ ...x, puntosRonda: [...(x.puntosRonda || []), nuevo] })),
      puntoForms: { ...s.puntoForms, [u.id]: { ...emptyPunto } },
    }));
  };
  const removePunto = (c: Cliente, u: Unidad, pid: number) =>
    setState(s => ({ clientes: mapUnidad(s.clientes, c.id, u.id, x => ({ ...x, puntosRonda: (x.puntosRonda || []).filter((p: { id: number }) => p.id !== pid) })) }));

  const onLogo = async (file?: File) => { if (file) { try { const logo = await fileToDataUrl(file); setClienteForm(f => ({ ...f, logo })); } catch (e) { alert((e as Error).message); } } };

  const filtered = clientes.filter(c => c.nombre.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div>
      {!active && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
            <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-building-line" style={{ color: C.primary }} />Clientes y Sedes</h4>
            <button onClick={() => { setClienteForm({ nombre: '', lat: '', lng: '', logo: '', zona: '' }); setFormError(''); setClienteModal(true); }} style={btnPrimary}><i className="ri-add-line" style={{ marginRight: 4 }} />Crear Cliente</button>
          </div>
          <div style={{ position: 'relative', marginBottom: 16, maxWidth: 320 }}>
            <i className="ri-search-line" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: C.soft, fontSize: 14 }} />
            <input value={search} onChange={e => setState({ clienteSearch: e.target.value })} placeholder="Buscar cliente..." style={{ width: '100%', padding: '9px 12px 9px 34px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 12.5, boxSizing: 'border-box' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(120px,1fr))', gap: 16 }}>
            {filtered.map(c => (
              <div key={c.id} onClick={() => setState({ activeClienteId: c.id })} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '16px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, cursor: 'pointer', textAlign: 'center' }}>
                <ClienteLogo cliente={c} size={56} />
                <div style={{ fontSize: 11.5, fontWeight: 700, lineHeight: 1.2 }}>{c.nombre}</div>
                <div style={{ fontSize: 9.5, color: C.soft }}>{c.unidades.length} unidad(es)</div>
              </div>
            ))}
            {!filtered.length && <div style={{ gridColumn: '1/-1', color: C.dim, fontSize: 12, padding: 20, textAlign: 'center' }}>No se encontraron clientes.</div>}
          </div>
        </>
      )}

      {active && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <i className="ri-arrow-left-line" onClick={() => setState({ activeClienteId: null })} style={{ color: C.soft, fontSize: 20, cursor: 'pointer' }} />
              <ClienteLogo cliente={active} size={38} />
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{active.nombre}</div>
                <div style={{ fontSize: 11, color: C.soft }}><i className="ri-map-pin-2-line" style={{ marginRight: 4 }} />{active.lat}, {active.lng}</div>
                {active.zona && <div style={{ fontSize: 11, color: C.soft }}><i className="ri-map-2-line" style={{ marginRight: 4, color: C.success }} />{active.zona} · Responsable: {byName(active.zona)?.responsable || active.responsable || '—'}</div>}
              </div>
            </div>
            <button onClick={() => openQr(zonalQr(active))} style={{ padding: '6px 10px', border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, color: C.primary, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}><i className="ri-qr-code-line" style={{ marginRight: 4 }} />QR Zonal</button>
          </div>

          <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Unidades — toca una para ver sus agentes asignados</div>
          {active.unidades.map((u: Unidad) => {
            const agentes = (u.agentesIds || []).map((id: number) => people.find(p => p.id === id)).filter(Boolean) as Person[];
            const pf = { ...emptyPunto, ...puntoForms[u.id] };
            return (
              <div key={u.id} onClick={() => setAgentesView({ clienteId: active.id, unidadId: u.id })} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, marginBottom: 10, cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8, gap: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>{u.nominativo}</span>
                  <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10, background: tint(C.primary), color: C.primary }}>{u.zona}</span>
                </div>
                <div style={{ fontSize: 11, color: C.soft, marginBottom: 4 }}><i className="ri-map-pin-2-line" style={{ marginRight: 4 }} />{u.lat}, {u.lng}</div>
                <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}><i className="ri-shield-user-line" style={{ marginRight: 4 }} />Responsable de Zona: {u.responsable}</div>
                {u.imei && <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}><i className="ri-smartphone-line" style={{ marginRight: 4 }} />IMEI: {u.imei}</div>}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <button onClick={e => { e.stopPropagation(); openQr(rondaQr(u, active)); }} style={{ padding: '5px 10px', border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, color: C.success, fontSize: 10.5, fontWeight: 600, cursor: 'pointer' }}><i className="ri-qr-code-line" style={{ marginRight: 4 }} />QR Ronda Agente</button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <div style={{ display: 'flex', paddingLeft: 6 }}>
                      {agentes.slice(0, 4).map(p => <img key={p.id} src={avatarUrl(p.name, '16c98d')} alt={p.name} style={{ width: 24, height: 24, borderRadius: '50%', border: `2px solid ${C.card}`, marginLeft: -6 }} />)}
                    </div>
                    <span style={{ fontSize: 10.5, color: C.soft, marginLeft: 6 }}>{agentes.length} agente(s) <i className="ri-arrow-right-s-line" /></span>
                  </div>
                </div>

                <div onClick={e => e.stopPropagation()} style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.border}`, cursor: 'default' }}>
                  <div style={{ fontSize: 10.5, color: C.soft, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}><i className="ri-map-pin-time-line" />Puntos de Marcación de Ronda</div>
                  {(u.puntosRonda || []).map((pt: { id: number; nombre: string; hora?: string; horario?: string; lat: string; lng: string }) => (
                    <div key={pt.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 7, padding: '7px 9px', marginBottom: 6 }}>
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 600 }}>{pt.nombre} <span style={{ color: C.soft, fontWeight: 400 }}>· {pt.hora || pt.horario}</span></div>
                        <div style={{ fontSize: 9.5, color: C.dim }}>{pt.lat}, {pt.lng}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <i className="ri-qr-code-line" title="Ver QR" onClick={() => openQr(puntoQr(pt, u, active))} style={{ cursor: 'pointer', color: C.primary, fontSize: 15 }} />
                        <i className="ri-delete-bin-line" title="Eliminar" onClick={() => removePunto(active, u, pt.id)} style={{ cursor: 'pointer', color: C.soft, fontSize: 13 }} />
                      </div>
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap' }}>
                    <input value={pf.nombre} onChange={e => setPuntoField(u.id, 'nombre', e.target.value)} placeholder="Nombre punto" style={{ ...smallInput, flex: 1.4, minWidth: 90 }} />
                    <input value={pf.lat} onChange={e => setPuntoField(u.id, 'lat', e.target.value)} placeholder="Latitud" style={{ ...smallInput, flex: 1, minWidth: 70 }} />
                    <input value={pf.lng} onChange={e => setPuntoField(u.id, 'lng', e.target.value)} placeholder="Longitud" style={{ ...smallInput, flex: 1, minWidth: 70 }} />
                    <input type="time" value={pf.hora} onChange={e => setPuntoField(u.id, 'hora', e.target.value)} style={{ ...smallInput, width: 88 }} />
                    <button onClick={() => addPunto(active, u)} style={{ padding: '6px 10px', border: 'none', borderRadius: 6, background: C.primary, color: '#fff', fontSize: 10.5, fontWeight: 700, cursor: 'pointer' }}>+</button>
                  </div>
                </div>
              </div>
            );
          })}
          <button onClick={() => { setUnidadForm({ ...emptyUnidad, zona: active.zona || '' }); setFormError(''); setUnidadModalFor(active.id); }} style={{ padding: '7px 12px', border: `1px dashed ${C.primary}`, borderRadius: 8, background: 'transparent', color: C.primary, fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}><i className="ri-add-line" style={{ marginRight: 4 }} />Agregar Unidad</button>
        </div>
      )}

      {agentesView && <UnidadAgentesModal clientes={clientes} {...agentesView} onClose={() => setAgentesView(null)} />}

      {clienteModal && (
        <Modal title="Nuevo Cliente" width={400} onClose={() => setClienteModal(false)}
          footer={<><button onClick={() => setClienteModal(false)} style={btnCancel}>Cancelar</button><button onClick={saveCliente} style={btnSave}>Guardar Cliente</button></>}>
          <label style={label}>Logo del Cliente</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0 12px' }}>
            <ClienteLogo cliente={{ nombre: clienteForm.nombre || '?', logo: clienteForm.logo }} size={48} />
            <label style={{ padding: '7px 12px', border: `1px dashed ${C.primary}`, borderRadius: 8, color: C.primary, fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}>
              <i className="ri-image-add-line" style={{ marginRight: 4 }} />{clienteForm.logo ? 'Cambiar logo' : 'Subir logo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => onLogo(e.target.files?.[0])} />
            </label>
          </div>
          <label style={label}>Nombre del Cliente</label>
          <input value={clienteForm.nombre} onChange={e => setClienteForm(f => ({ ...f, nombre: e.target.value }))} style={fieldInput()} />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}><label style={label}>Latitud</label><input value={clienteForm.lat} onChange={e => setClienteForm(f => ({ ...f, lat: e.target.value }))} placeholder="-2.1710" style={fieldInput()} /></div>
            <div style={{ flex: 1 }}><label style={label}>Longitud</label><input value={clienteForm.lng} onChange={e => setClienteForm(f => ({ ...f, lng: e.target.value }))} placeholder="-79.9224" style={fieldInput()} /></div>
          </div>
          <ZonaPicker zonas={zonas} value={clienteForm.zona} onChange={zona => setClienteForm(f => ({ ...f, zona }))} responsable={byName(clienteForm.zona)?.responsable} />
          {formError && <div role="alert" style={{ color: C.danger, fontSize: 12, marginTop: 8 }}>{formError}</div>}
        </Modal>
      )}

      {unidadModalFor != null && (
        <Modal title={`Nueva Unidad — ${clientes.find(c => c.id === unidadModalFor)?.nombre || ''}`} width={440} onClose={() => setUnidadModalFor(null)}
          footer={<><button onClick={() => setUnidadModalFor(null)} style={btnCancel}>Cancelar</button><button onClick={saveUnidad} style={btnSave}>Guardar Unidad</button></>}>
          <label style={label}>Nominativo de la Unidad</label>
          <input value={unidadForm.nominativo} onChange={e => setUnidadForm(f => ({ ...f, nominativo: e.target.value }))} style={fieldInput()} />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}><label style={label}>Latitud</label><input value={unidadForm.lat} onChange={e => setUnidadForm(f => ({ ...f, lat: e.target.value }))} style={fieldInput()} /></div>
            <div style={{ flex: 1 }}><label style={label}>Longitud</label><input value={unidadForm.lng} onChange={e => setUnidadForm(f => ({ ...f, lng: e.target.value }))} style={fieldInput()} /></div>
          </div>
          <ZonaPicker zonas={zonas} value={unidadForm.zona} onChange={zona => setUnidadForm(f => ({ ...f, zona }))} responsable={byName(unidadForm.zona)?.responsable} />
          <label style={label}>IMEI del Celular Asignado</label>
          <input value={unidadForm.imei} onChange={e => setUnidadForm(f => ({ ...f, imei: e.target.value }))} placeholder="359123456789012" inputMode="numeric" style={{ ...fieldInput(), marginBottom: 14 }} />
          <label style={label}>Agentes que prestarán servicio en esta unidad</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: '6px 0 0', maxHeight: 140, overflowY: 'auto' }}>
            {people.filter(p => p.role === 'agentes').map(p => {
              const on = unidadForm.agentesIds.includes(p.id);
              return (
                <div key={p.id} onClick={() => setUnidadForm(f => ({ ...f, agentesIds: on ? f.agentesIds.filter(x => x !== p.id) : [...f.agentesIds, p.id] }))}
                  style={{ padding: '6px 8px', borderRadius: 6, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, background: C.bg }}>
                  <i className={on ? 'ri-checkbox-fill' : 'ri-checkbox-blank-line'} style={{ color: C.primary }} /><span>{p.name}</span>
                </div>
              );
            })}
          </div>
          {formError && <div role="alert" style={{ color: C.danger, fontSize: 12, marginTop: 8 }}>{formError}</div>}
        </Modal>
      )}
    </div>
  );
}

/** Faces of the agents assigned to a unidad with their shift status. */
function UnidadAgentesModal({ clientes, clienteId, unidadId, onClose }: { clientes: Cliente[]; clienteId: number; unidadId: number; onClose: () => void }) {
  const c = clientes.find(x => x.id === clienteId);
  const u = c?.unidades.find((x: Unidad) => x.id === unidadId);
  const { people } = usePeople();
  if (!c || !u) return null;
  const agentes = (u.agentesIds || []).map((id: number) => people.find(p => p.id === id)).filter(Boolean) as Person[];
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 24, width: 480, maxWidth: '100%', maxHeight: '80vh', overflowY: 'auto', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 6 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{u.nominativo}</div>
            <div style={{ fontSize: 11.5, color: C.soft }}>{c.nombre} · {u.zona}</div>
          </div>
          <i className="ri-close-line" onClick={onClose} style={{ color: C.soft, fontSize: 20, cursor: 'pointer' }} />
        </div>
        <div style={{ fontSize: 11, color: C.soft, margin: '14px 0 10px' }}>Agentes asignados a esta unidad</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(110px,1fr))', gap: 12 }}>
          {agentes.map(p => {
            const activo = p.status !== 'offline';
            const color = activo ? C.success : C.soft;
            return (
              <div key={p.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center' }}>
                <img src={avatarUrl(p.name, '6A5AE0')} alt={p.name} style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: `2px solid ${C.border}` }} />
                <div style={{ fontSize: 11, fontWeight: 600 }}>{p.name}</div>
                <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 9.5, fontWeight: 700, background: tint(color), color }}>{activo ? 'Activo en unidad' : 'Turno finalizado'}</span>
              </div>
            );
          })}
        </div>
        {!agentes.length && <div style={{ textAlign: 'center', padding: '20px 10px', color: C.dim, fontSize: 12 }}>Sin agentes asignados a esta unidad.</div>}
      </div>
    </div>
  );
}


/** Zone selector (grouped by region) showing the zone's responsible, which the client/unit inherits. */
function ZonaPicker({ zonas, value, onChange, responsable }: { zonas: { nombre: string; region: string }[]; value: string; onChange: (z: string) => void; responsable?: string }) {
  const regiones = [...new Set(zonas.map(z => z.region))];
  return (
    <>
      <label style={label}>Zona a la que pertenece</label>
      <select value={value} onChange={e => onChange(e.target.value)} style={fieldInput()}>
        <option value="">Seleccionar zona</option>
        {regiones.map(r => <optgroup key={r} label={r}>{zonas.filter(z => z.region === r).map(z => <option key={z.nombre} value={z.nombre}>{z.nombre}</option>)}</optgroup>)}
      </select>
      <label style={label}>Responsable de la Zona</label>
      <div style={{ ...fieldInput(), display: 'flex', alignItems: 'center', gap: 8, color: responsable ? C.text : C.soft }}>
        <i className="ri-shield-user-line" style={{ color: C.success }} />
        {value ? (responsable || 'Esta zona no tiene responsable — asígnelo en el módulo Zonas') : 'Se asigna automáticamente según la zona'}
      </div>
    </>
  );
}
