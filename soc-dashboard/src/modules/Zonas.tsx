import { useMemo, useState } from 'react';
import { useApp, nextId } from '../store/AppStore';
import { useZonas, REGIONES } from '../store/zonas';
import type { Zona } from '../store/zonas';
import { Modal, card, label, btnPrimary, btnGhost } from '../components/ui';
import { avatarUrl } from '../lib/avatar';
import { C, tint } from '../lib/theme';
import type { Cliente, Unidad } from './B_shared';

const field = { width: '100%', padding: '9px 10px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 12.5, boxSizing: 'border-box' as const, marginBottom: 12 };
const empty: Omit<Zona, 'id'> = { nombre: '', region: 'Guayaquil', responsable: '', responsableUsername: '', celular: '', imei: '', placa: '' };
const PLACA = /^[A-Z]{3}-?\d{3,4}$/; // Ecuador: ABC-1234 (motos: AB-123A also accepted below)
const PLACA_MOTO = /^[A-Z]{2}-?\d{3}[A-Z]$/;
const celularDe = (z: Zona) => z.celular || z.telefono || '';

/**
 * Zonas y Responsables: each zone has one responsible (Líder Zonal / Supervisor / Coordinador).
 * Clients and units pick their zone and inherit its responsible; changing it here updates every unit
 * of the zone, so the new leader sees them in the app right away.
 */
export default function Zonas() {
  const { state, setState } = useApp();
  const { zonas, supervisores } = useZonas();
  const clientes: Cliente[] = state.clientes || [];
  const readOnly = !!state.readOnly;
  const [form, setForm] = useState<(Omit<Zona, 'id'> & { id?: number }) | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const uso = useMemo(() => {
    const m: Record<string, { clientes: Set<number>; unidades: number }> = {};
    for (const c of clientes) for (const u of c.unidades || []) {
      const z = (m[u.zona] ||= { clientes: new Set(), unidades: 0 });
      z.clientes.add(c.id); z.unidades++;
    }
    for (const c of clientes) if (c.zona) (m[c.zona] ||= { clientes: new Set(), unidades: 0 }).clientes.add(c.id);
    return m;
  }, [clientes]);

  const save = () => {
    if (!form) return;
    const nombre = form.nombre.trim();
    if (!nombre) { setError('Escriba el nombre de la zona.'); return; }
    if (zonas.some(z => z.nombre.toLowerCase() === nombre.toLowerCase() && z.id !== form.id)) { setError('Ya existe una zona con ese nombre.'); return; }
    if (!form.region) { setError('Seleccione la región.'); return; }
    if (!form.responsable) { setError('Seleccione el supervisor responsable de la zona.'); return; }
    const celular = (form.celular || '').trim();
    if (celular && celular.replace(/\D/g, '').length < 9) { setError('El número celular no es válido.'); return; }
    const imei = (form.imei || '').replace(/\D/g, '');
    if (imei && imei.length !== 15) { setError('El IMEI debe tener 15 dígitos (marque *#06# en el celular).'); return; }
    const placa = (form.placa || '').trim().toUpperCase().replace(/\s+/g, '');
    if (placa && !PLACA.test(placa) && !PLACA_MOTO.test(placa)) { setError('Placa inválida. Formato: ABC-1234 (moto: AB-123C).'); return; }
    const prev = zonas.find(z => z.id === form.id);
    const zona: Zona = { ...form, id: form.id ?? nextId(zonas), nombre, responsable: form.responsable.trim(), celular, imei, placa: placa && !placa.includes('-') ? placa.replace(/^([A-Z]{2,3})/, '$1-') : placa };
    delete zona.telefono; delete zona.correo;
    const oldName = prev?.nombre;
    setState(s => {
      const list: Zona[] = s.zonas && s.zonas.length ? s.zonas : zonas;
      const next = prev ? list.map(z => (z.id === zona.id ? zona : z)) : [...list, zona];
      // Propagate name/responsible to clients, units and uploaded schedules of this zone.
      const touch = (zn?: string) => zn === nombre || (oldName && zn === oldName);
      const cl = (s.clientes || []).map((c: Cliente) => ({
        ...c,
        ...(touch(c.zona) ? { zona: nombre, responsable: zona.responsable } : {}),
        unidades: (c.unidades || []).map((u: Unidad) => (touch(u.zona) ? { ...u, zona: nombre, responsable: zona.responsable } : u)),
      }));
      const hz = (s.horarioZonas || []).map((h: { zona: string }) => (touch(h.zona) ? { ...h, zona: nombre, responsable: zona.responsable || '—' } : h));
      return { zonas: next, clientes: cl, horarioZonas: hz };
    });
    setForm(null); setError('');
  };

  const remove = (z: Zona) => {
    const u = uso[z.nombre];
    if (u && (u.unidades || u.clientes.size)) return;
    if (!confirm(`¿Eliminar la ${z.nombre}?`)) return;
    setState(s => ({ zonas: (s.zonas && s.zonas.length ? s.zonas : zonas).filter((x: Zona) => x.id !== z.id) }));
  };

  const q = search.trim().toLowerCase();
  const visible = zonas.filter(z => !q || [z.nombre, z.responsable, z.region, z.placa || '', z.imei || ''].some(v => v.toLowerCase().includes(q)));
  const regiones = [...new Set(visible.map(z => z.region))].sort((a, b) => REGIONES.indexOf(a) - REGIONES.indexOf(b));
  const sinResponsable = zonas.filter(z => !z.responsable).length;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, fontSize: 20, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-map-2-line" style={{ color: C.primary }} />Zonas</h4>
        {!readOnly && <button onClick={() => { setForm({ ...empty }); setError(''); }} style={btnPrimary}><i className="ri-add-line" style={{ marginRight: 4 }} />Crear Zona</button>}
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', ...card, padding: '12px 16px', marginBottom: 16 }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
          <i className="ri-search-line" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: C.soft, fontSize: 14 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar zona, región, responsable o placa..." style={{ ...field, marginBottom: 0, paddingLeft: 34 }} />
        </div>
        <span style={{ fontSize: 12, color: C.soft }}><strong style={{ color: C.text }}>{zonas.length}</strong> zonas</span>
        {sinResponsable > 0 && <span style={{ fontSize: 12, color: C.warning }}><i className="ri-error-warning-line" style={{ marginRight: 4 }} />{sinResponsable} sin responsable asignado</span>}
      </div>

      {regiones.map(r => (
        <div key={r} style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 12, color: C.soft, fontWeight: 700, letterSpacing: 1, marginBottom: 8, textTransform: 'uppercase' }}>{r}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 12 }}>
            {visible.filter(z => z.region === r).map(z => {
              const u = uso[z.nombre];
              return (
                <div key={z.id} style={{ ...card, padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 10 }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{z.nombre}</span>
                    {!readOnly && (
                      <div style={{ display: 'flex', gap: 10 }}>
                        <i className="ri-edit-line" role="button" aria-label={`Editar ${z.nombre}`} onClick={() => { setForm({ ...empty, ...z }); setError(''); }} style={{ cursor: 'pointer', color: C.primary }} />
                        <i className="ri-delete-bin-line" role="button" aria-label={`Eliminar ${z.nombre}`} title={u?.unidades ? 'Tiene unidades asignadas' : 'Eliminar'} onClick={() => remove(z)} style={{ cursor: u?.unidades || u?.clientes.size ? 'not-allowed' : 'pointer', color: C.soft, opacity: u?.unidades || u?.clientes.size ? 0.4 : 1 }} />
                      </div>
                    )}
                  </div>
                  {z.responsable ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <img src={avatarUrl(z.responsable, '16c98d')} alt="" style={{ width: 34, height: 34, borderRadius: '50%' }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600 }}>{z.responsable}</div>
                        <div style={{ fontSize: 10.5, color: C.soft }}>Supervisor responsable</div>
                      </div>
                    </div>
                  ) : <div style={{ fontSize: 12, color: C.warning }}><i className="ri-user-unfollow-line" style={{ marginRight: 4 }} />Sin responsable asignado</div>}
                  {z.responsable && (celularDe(z) || z.imei || z.placa) && (
                    <div style={{ display: 'grid', gap: 3, marginTop: 10, fontSize: 11, color: C.soft }}>
                      {celularDe(z) && <span><i className="ri-smartphone-line" style={{ marginRight: 5 }} />{celularDe(z)}</span>}
                      {z.imei && <span><i className="ri-barcode-line" style={{ marginRight: 5 }} />IMEI {z.imei}</span>}
                      {z.placa && <span><i className="ri-car-line" style={{ marginRight: 5 }} />Placa {z.placa}</span>}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                    <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10.5, background: tint(C.primary), color: C.soft }}>{u?.clientes.size || 0} cliente(s)</span>
                    <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: 10.5, background: tint(C.success), color: C.success }}>{u?.unidades || 0} unidad(es)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {!visible.length && <div style={{ textAlign: 'center', padding: '40px 10px', color: C.dim, fontSize: 12 }}>No hay zonas que coincidan.</div>}

      {form && (
        <Modal title={form.id ? `Editar ${form.nombre}` : 'Nueva Zona'} icon="ri-map-2-line" width={420} onClose={() => setForm(null)}
          footer={<><button onClick={() => setForm(null)} style={btnGhost}>Cancelar</button><button onClick={save} style={btnPrimary}>Guardar Zona</button></>}>
          <label style={label}>Zona</label>
          <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} placeholder="Zona 18" style={field} />
          <label style={label}>Región</label>
          <select value={form.region} onChange={e => setForm({ ...form, region: e.target.value })} style={field}>
            {REGIONES.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          <label style={label}>Responsable (usuario Supervisor)</label>
          <select value={form.responsable} onChange={e => {
            const sv = supervisores.find(x => x.nombres === e.target.value);
            setForm({ ...form, responsable: e.target.value, responsableUsername: sv?.username || '', celular: form.celular || sv?.celular || '' });
          }} style={field}>
            <option value="">Seleccionar supervisor</option>
            {[...new Set([...supervisores.map(x => x.nombres), ...(form.responsable ? [form.responsable] : [])])].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          {!supervisores.length && <div style={{ fontSize: 11, color: C.warning, margin: '-6px 0 12px' }}>No hay usuarios Supervisor. Créelos en Róster Operativo con perfil Supervisor.</div>}
          <div style={{ fontSize: 12, fontWeight: 700, margin: '4px 0 8px', color: C.soft }}><i className="ri-profile-line" style={{ marginRight: 6 }} />Datos del responsable</div>
          <label style={label}>Número celular</label>
          <input value={form.celular || ''} onChange={e => setForm({ ...form, celular: e.target.value })} placeholder="+593 99 000 0000" inputMode="tel" style={field} />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}><label style={label}>IMEI del celular</label><input value={form.imei || ''} onChange={e => setForm({ ...form, imei: e.target.value.replace(/\D/g, '').slice(0, 15) })} placeholder="15 dígitos" inputMode="numeric" style={field} /></div>
            <div style={{ flex: 1 }}><label style={label}>Placa del vehículo</label><input value={form.placa || ''} onChange={e => setForm({ ...form, placa: e.target.value.toUpperCase() })} placeholder="GBC-1234" style={field} /></div>
          </div>
          {form.id != null && <div style={{ fontSize: 11, color: C.soft }}><i className="ri-information-line" style={{ marginRight: 4 }} />El cambio de responsable se aplica a todos los clientes y unidades de esta zona.</div>}
          {error && <div role="alert" style={{ color: C.danger, fontSize: 12, marginTop: 8 }}>{error}</div>}
        </Modal>
      )}
    </div>
  );
}
