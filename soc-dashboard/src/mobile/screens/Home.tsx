import { asset } from '../../lib/asset';
import { useMemo, useState } from 'react';
import { C } from '../../lib/theme';
import { isLider, useMobile } from '../store';
import { currentPosition } from '../gps';
import { initialsOf } from '../../lib/avatar';
import ZonalHome, { ZonalStats } from './ZonalHome';
import { useOnSite } from './M1_data';
import type { ScreenProps } from './M1_ui';

/** Inicio: header with user menu, pánico / emergencia / llamada, and the on-site panel (agent) or ZonalHome (líder). */
export default function Home({ go }: ScreenProps) {
  const { session, boot, enqueue, logout } = useMobile();
  const user = session!.user;
  const lider = isLider(user);
  const [menu, setMenu] = useState(false);
  const [msg, setMsg] = useState('');
  const [search, setSearch] = useState('');
  const { visitas, vehiculos, empleados } = useOnSite();

  const alerta = async (tipo: 'PÁNICO' | 'EMERGENCIA') => {
    if (!window.confirm(tipo === 'PÁNICO' ? '¿Activar botón de pánico? Se notificará al SOC de inmediato.' : '¿Reportar emergencia al Command Center?')) return;
    navigator.vibrate?.([200, 100, 200]);
    const pos = await currentPosition();
    enqueue('alerta', 'create', { tipo, lat: pos?.lat ?? null, lng: pos?.lng ?? null });
    setMsg(tipo === 'PÁNICO' ? 'Botón de pánico activado — SOC notificado, ayuda en camino.' : 'Emergencia reportada al Command Center.');
  };

  const dentro = {
    visitas: visitas.filter(v => !v.horaSalida),
    vehiculos: vehiculos.filter(v => !v.horaSalida),
    empleados: empleados.filter(e => !e.horaSalida),
  };
  const onSite = useMemo(() => {
    const all = [
      ...dentro.visitas.map(v => ({ nombre: v.nombres, area: v.area || 'Visitante', cedula: v.cedula || '—', hora: v.horaIngreso, icon: 'ri-user-line', color: C.primary })),
      ...dentro.vehiculos.map(v => ({ nombre: v.nombre, area: `Conductor · ${v.placa}`, cedula: v.cedula || '—', hora: v.horaIngreso, icon: 'ri-steering-2-line', color: C.success })),
      ...dentro.empleados.map(e => ({ nombre: e.nombre, area: e.area ? `Empleado · ${e.area}` : 'Empleado', cedula: e.cedula || '—', hora: e.horaIngreso, icon: 'ri-briefcase-line', color: C.warning })),
    ];
    const q = search.trim().toLowerCase();
    return all.filter(p => !q || String(p.nombre).toLowerCase().includes(q) || String(p.cedula).toLowerCase().includes(q));
  }, [dentro.visitas, dentro.vehiculos, dentro.empleados, search]);

  const cargo = lider ? `${user.perfil}${boot?.zonal?.length ? ` · ${boot.zonal.length} cliente(s)` : ''}` : `${user.perfil}${boot?.unidad ? ` · ${boot.unidad.nominativo}` : ''}`;
  const tel = (boot?.numeroAdmin || '').replace(/\s/g, '');

  return (
    <div style={{ padding: '20px 16px', position: 'relative', overflow: 'hidden', minHeight: '100%', boxSizing: 'border-box' }}>
      <img src={asset('/uploads/pasted-1787502536697-0.png')} alt="" style={{ position: 'absolute', top: 0, left: '-75%', width: '150%', height: '100%', objectFit: 'cover', opacity: 0.1, pointerEvents: 'none', zIndex: 0 }} />
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <img src={asset('/uploads/app-liderman-logo.png')} alt="App Liderman — Bitácora Digital" style={{ height: 64, width: 64 }} />
          <div style={{ fontSize: 9, letterSpacing: 1.5, color: C.dim }}>ECOSISTEMA DE INFORMACIÓN</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24, position: 'relative' }}>
          {user.foto
            ? <img src={user.foto} alt="" style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }} />
            : <div style={{ width: 44, height: 44, borderRadius: '50%', background: C.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{initialsOf(user.nombres)}</div>}
          <div role="button" onClick={() => setMenu(v => !v)} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', flex: 1, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.nombres}</div>
              <div style={{ fontSize: 11, color: C.soft }}>{cargo}</div>
            </div>
            <i className="ri-arrow-down-s-line" style={{ color: C.soft, fontSize: 16 }} />
          </div>
          {menu && (
            <div style={{ position: 'absolute', top: 48, left: 54, background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 6, minWidth: 150, boxShadow: '0 8px 20px rgba(0,0,0,.4)', zIndex: 20 }}>
              <div role="button" onClick={() => { setMenu(false); go('perfil'); }} style={{ padding: '8px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}><i className="ri-user-3-line" />Mi Perfil</div>
              <div role="button" onClick={() => { setMenu(false); logout(); }} style={{ padding: '8px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, color: C.danger }}><i className="ri-logout-box-line" />Cerrar Sesión</div>
            </div>
          )}
        </div>

        {lider && <ZonalStats />}
        {!lider && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 14, marginBottom: 18 }}>
            <div style={{ textAlign: 'center' }}><div style={{ fontSize: 20, fontWeight: 800, color: C.success }}>{dentro.vehiculos.length}</div><div style={{ fontSize: 9.5, color: C.soft, marginTop: 2 }}>Vehículos</div></div>
            <div style={{ textAlign: 'center', borderLeft: `1px solid ${C.border}`, borderRight: `1px solid ${C.border}` }}><div style={{ fontSize: 20, fontWeight: 800, color: C.primary }}>{dentro.visitas.length}</div><div style={{ fontSize: 9.5, color: C.soft, marginTop: 2 }}>Visitas</div></div>
            <div style={{ textAlign: 'center' }}><div style={{ fontSize: 20, fontWeight: 800, color: C.warning }}>{dentro.empleados.length}</div><div style={{ fontSize: 9.5, color: C.soft, marginTop: 2 }}>Empleados</div></div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 22 }}>
          <button onClick={() => alerta('PÁNICO')} style={{ background: C.danger, border: 'none', borderRadius: 10, padding: '8px 6px', textAlign: 'center', cursor: 'pointer' }}>
            <i className="ri-phone-fill" style={{ fontSize: 15, color: '#fff' }} /><div style={{ fontSize: 8.5, color: '#fff', fontWeight: 700, marginTop: 3 }}>Pánico</div>
          </button>
          <button onClick={() => alerta('EMERGENCIA')} style={{ background: C.warning, border: 'none', borderRadius: 10, padding: '8px 6px', textAlign: 'center', cursor: 'pointer' }}>
            <i className="ri-alarm-warning-fill" style={{ fontSize: 15, color: '#1a1400' }} /><div style={{ fontSize: 8.5, color: '#1a1400', fontWeight: 700, marginTop: 3 }}>Emergencia</div>
          </button>
          <a href={tel ? `tel:${tel}` : undefined} onClick={e => { if (!tel) { e.preventDefault(); setMsg('No hay número de administrador configurado en el SOC.'); } }} style={{ background: C.primary, borderRadius: 10, padding: '8px 6px', textAlign: 'center', cursor: 'pointer', textDecoration: 'none', display: 'block' }}>
            <i className="ri-phone-line" style={{ fontSize: 15, color: '#fff' }} /><div style={{ fontSize: 8.5, color: '#fff', fontWeight: 700, marginTop: 3 }}>Llamada</div>
          </a>
        </div>

        {msg && <div onClick={() => setMsg('')} style={{ background: C.card, border: `1px solid ${C.danger}`, borderRadius: 10, padding: '10px 12px', marginBottom: 16, fontSize: 11.5, color: C.danger }}>{msg}</div>}

        {lider ? <ZonalHome go={go} /> : (
          <>
            <div style={{ fontSize: 11, color: C.soft, marginBottom: 8 }}>Personal dentro de las instalaciones</div>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nombre o cédula..." style={{ width: '100%', marginBottom: 10, padding: '9px 12px', background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, color: C.text, fontSize: 16, boxSizing: 'border-box' }} />
            {onSite.map((p, i) => (
              <div key={i} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 12px', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: '50%', background: `${p.color}26`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><i className={p.icon} style={{ fontSize: 15, color: p.color }} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>{p.nombre}</div>
                  <div style={{ fontSize: 10, color: C.soft }}>{p.area} · CI {p.cedula}</div>
                </div>
                <span style={{ fontSize: 9, color: C.soft }}>{p.hora}</span>
              </div>
            ))}
            {!onSite.length && <div style={{ textAlign: 'center', padding: '24px 10px', color: C.dim, fontSize: 11.5 }}>{search ? 'Nadie coincide con la búsqueda.' : 'No hay personal dentro de las instalaciones.'}</div>}
          </>
        )}
      </div>
    </div>
  );
}
