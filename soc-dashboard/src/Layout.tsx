import { asset } from './lib/asset';
import { useEffect, useState } from 'react';
import { useApp } from './store/AppStore';
import { menuDefs } from './lib/constants';
import type { View } from './lib/constants';
import { C } from './lib/theme';
import { QrModal } from './components/QrModal';
import Seguridad2FA from './components/Seguridad2FA';
import { modules } from './modules';

/** Module permission names (Róster Operativo) → SOC views. */
const PERMISO_VIEWS: Record<string, View[]> = {
  'Monitor Operativo': ['monitor'], 'Dashboard Bitácoras': ['dashboard'], 'Ubicación GPS': ['tracking'], 'Eventos y Avisos': ['eventos'],
  'Clientes y Sedes': ['clientes', 'zonas'], 'Puntos de Control': ['puntos', 'marcaciones'], 'Liderbot': ['liderbot'], 'Reportería': ['biblioteca', 'horarios', 'departamentos'],
};

/** SOC shell: sidebar navigation, top bar (title, sync clock, user menu) and the active module. */
export default function Layout({ onLogout }: { onLogout: () => void }) {
  const { state, setState } = useApp();
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('es-EC'));
  const [userMenu, setUserMenu] = useState(false);
  const [show2fa, setShow2fa] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date().toLocaleTimeString('es-EC')), 1000);
    return () => clearInterval(t);
  }, []);

  const user = state.sessionUser as { nombres: string; perfil: string; permisos: string[]; tipo: string; totpEnabled?: boolean; requires2faSetup?: boolean } | undefined;
  const isAdminUser = !user || (user.tipo === 'liderman' && user.perfil === 'Administrador');
  // Non-admin users only see the modules the administrator granted them (Róster Operativo → módulos visibles).
  const visibleMenu = isAdminUser ? menuDefs : menuDefs.filter(m => (user!.permisos || []).some(p => PERMISO_VIEWS[p]?.includes(m.view)));
  const view: View = visibleMenu.some(m => m.view === state.view) ? state.view : (visibleMenu[0]?.view || 'monitor');
  const setView = (v: View) => { setState({ view: v }); setNavOpen(false); };
  const title = menuDefs.find(m => m.view === view)?.label || '';
  const Active = modules[view];
  const displayName = user ? user.nombres.toUpperCase() : 'FLORES MURILLO HARRY';
  const initials = (user?.nombres || 'Harry Flores').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

  return (
    <div className="soc-shell" style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: C.bg }}>
      <style>{`
        @media (max-width: 900px) {
          .soc-sidebar { position: fixed; z-index: 60; inset: 0 auto 0 0; transform: translateX(-100%); transition: transform .2s; }
          .soc-sidebar.open { transform: none; box-shadow: 0 0 40px rgba(0,0,0,.6); }
          .soc-burger { display: inline-flex !important; }
          .soc-sync { display: none !important; }
          .soc-main { padding: 16px !important; }
        }
      `}</style>
      {navOpen && <div onClick={() => setNavOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 55, background: 'rgba(0,0,0,.4)' }} />}

      <aside className={`soc-sidebar${navOpen ? ' open' : ''}`} style={{ width: 250, flexShrink: 0, background: C.bg, borderRight: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
        <div onClick={() => setView('monitor')} style={{ padding: '18px 16px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
          <img src={asset('/uploads/liderman_sin_fondo.png')} alt="Liderman" style={{ height: 34 }} />
          <div style={{ fontSize: 9, letterSpacing: 2, color: C.soft, marginTop: 2 }}>APP LIDERMAN — ECOSISTEMA DE INFORMACIÓN</div>
        </div>

        <div style={{ padding: '18px 16px', textAlign: 'center', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: `linear-gradient(135deg,${C.primary},${C.border})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18, margin: '0 auto 8px', border: `2px solid ${C.border}` }}>{initials}</div>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{user ? user.nombres : 'Harry Flores'}</div>
          <div style={{ fontSize: 11, color: C.muted }}>{user ? user.perfil : 'SOC Administrator'}</div>
        </div>

        <nav style={{ padding: '10px 8px', flex: 1 }}>
          {visibleMenu.map(m => {
            const active = view === m.view;
            return (
              <div key={m.view} role="button" tabIndex={0} onClick={() => setView(m.view)} onKeyDown={e => e.key === 'Enter' && setView(m.view)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 8, marginBottom: 2, cursor: 'pointer', background: active ? C.hover : 'transparent' }}>
                <i className={m.icon} style={{ fontSize: 16, color: active ? C.primary : (m.color || C.soft), width: 18 }} />
                <span style={{ fontSize: 13, color: C.text, fontWeight: active ? 600 : 400 }}>{m.label}</span>
              </div>
            );
          })}
        </nav>

        <div style={{ padding: '14px 16px', borderTop: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src={asset('/uploads/Flag_of_Ecuador.svg.png')} alt="Ecuador" style={{ height: 20, borderRadius: 2, boxShadow: `0 0 0 1px ${C.border}` }} />
          <span style={{ fontSize: 11, color: C.soft, fontWeight: 600 }}>Liderman Ecuador</span>
        </div>
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <header style={{ height: 62, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', borderBottom: `1px solid ${C.border}`, background: C.bg, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <i className="ri-menu-line soc-burger" onClick={() => setNavOpen(true)} style={{ display: 'none', fontSize: 20, cursor: 'pointer', color: C.soft }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div className="soc-sync" style={{ fontSize: 12, color: C.muted }}><i className="ri-time-line" style={{ marginRight: 4 }} />Sincronización: <strong style={{ color: C.text }}>{clock}</strong></div>
            <i className="ri-fullscreen-line" onClick={fullscreen} style={{ fontSize: 18, color: C.muted, cursor: 'pointer' }} />
            <div onClick={() => setUserMenu(v => !v)} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8, padding: '5px 10px', borderRadius: 8, background: C.chip, cursor: 'pointer' }}>
              <div style={{ width: 26, height: 26, borderRadius: '50%', background: C.primary, border: `2px solid ${C.primary}` }} />
              <span className="soc-sync" style={{ fontSize: 12, fontWeight: 700 }}>{displayName}</span>
              <i className="ri-arrow-down-s-line" style={{ color: C.muted }} />
              {userMenu && (
                <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 6, minWidth: 150, boxShadow: '0 8px 20px rgba(0,0,0,.4)', zIndex: 20 }}>
                  {state.serverMode && isAdminUser && (
                    <div onClick={() => setShow2fa(true)} style={{ padding: '8px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, color: C.text }}>
                      <i className={user?.totpEnabled ? 'ri-shield-check-line' : 'ri-shield-keyhole-line'} style={{ color: user?.totpEnabled ? C.success : C.warning }} />Verificación en dos pasos
                    </div>
                  )}
                  <div onClick={onLogout} style={{ padding: '8px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, color: C.danger }}><i className="ri-logout-box-line" />Cerrar Sesión</div>
                </div>
              )}
            </div>
          </div>
        </header>

        {!state.serverMode && <div style={{ padding: '6px 24px', fontSize: 11.5, background: `${C.warning}26`, color: C.warning, borderBottom: `1px solid ${C.border}` }}><i className="ri-information-line" style={{ marginRight: 6 }} />Modo demostración: sin servidor conectado, los datos se guardan solo en este navegador.</div>}
        {state.serverMode && state.readOnly && <div style={{ padding: '6px 24px', fontSize: 11.5, background: `${C.primary}26`, color: C.soft, borderBottom: `1px solid ${C.border}` }}><i className="ri-eye-line" style={{ marginRight: 6 }} />Acceso de consulta: puede ver y descargar reportes; los cambios solo los realiza el administrador.</div>}
        {state.syncError && <div role="alert" style={{ padding: '6px 24px', fontSize: 11.5, background: `${C.danger}26`, color: C.danger, borderBottom: `1px solid ${C.border}` }}>{state.syncError}</div>}
        <main className="soc-main" style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
          <Active />
        </main>
      </div>
      <QrModal />
      {show2fa && <Seguridad2FA onClose={() => setShow2fa(false)} onChange={enabled => setState(st => ({ sessionUser: { ...st.sessionUser, totpEnabled: enabled, requires2faSetup: enabled ? false : st.sessionUser?.requires2faSetup } }))} />}
      {state.serverMode && user?.requires2faSetup && !user.totpEnabled && !show2fa && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 180, background: 'rgba(5,8,16,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div role="alertdialog" style={{ background: C.bg, border: `1px solid ${C.warning}`, borderRadius: 12, padding: 24, width: 420, maxWidth: '100%', textAlign: 'center' }}>
            <i className="ri-shield-keyhole-line" style={{ fontSize: 40, color: C.warning }} />
            <h4 style={{ margin: '8px 0', fontSize: 16 }}>Active la verificación en dos pasos</h4>
            <p style={{ fontSize: 12.5, color: C.soft, margin: '0 0 16px' }}>Por seguridad, las cuentas de administrador deben confirmar el ingreso con un código del celular. Tarda menos de un minuto.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button onClick={onLogout} style={{ padding: '9px 16px', border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12.5, cursor: 'pointer' }}>Cerrar sesión</button>
              <button onClick={() => setShow2fa(true)} style={{ padding: '9px 16px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Activar ahora</button>
            </div>
          </div>
        </div>
      )}
      {state.liveAlert && (
        <div role="alert" style={{ position: 'fixed', top: 74, right: 24, zIndex: 200, background: C.danger, color: '#fff', borderRadius: 10, padding: '12px 16px', boxShadow: '0 10px 30px rgba(0,0,0,.5)', maxWidth: 340 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
            <strong><i className="ri-alarm-warning-fill" style={{ marginRight: 6 }} />{state.liveAlert.tipo}</strong>
            <i className="ri-close-line" style={{ cursor: 'pointer' }} onClick={() => setState({ liveAlert: null })} />
          </div>
          <div style={{ fontSize: 12, marginTop: 4 }}>{state.liveAlert.usuario} activó una alerta. Revise el Command Center.</div>
          <button onClick={() => setState({ liveAlert: null, view: 'monitor', monitorTab: 'alarmas' })} style={{ marginTop: 8, background: '#fff', color: C.danger, border: 'none', borderRadius: 6, padding: '5px 10px', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Ver alarmas</button>
        </div>
      )}
      {state.lastCredentials?.length > 0 && (
        <div onClick={() => setState({ lastCredentials: null })} style={{ position: 'fixed', inset: 0, background: 'rgba(5,8,16,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 150, padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 22, width: 420, maxWidth: '100%' }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 15 }}><i className="ri-key-2-line" style={{ color: C.primary, marginRight: 6 }} />Credenciales de ingreso</h4>
            <p style={{ fontSize: 12, color: C.soft, margin: '0 0 12px' }}>Entregue estas credenciales al usuario. La contraseña no se volverá a mostrar.</p>
            {(state.lastCredentials as { username: string; password: string; telefono: string }[]).map(c => (
              <div key={c.username} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 10, marginBottom: 8, fontSize: 12.5 }}>
                <div>Usuario: <strong>{c.username}</strong></div>
                <div>Contraseña: <strong style={{ fontFamily: 'monospace' }}>{c.password}</strong></div>
                {c.telefono && <a href={`https://wa.me/${c.telefono.replace(/\D/g, '')}?text=${encodeURIComponent(`App Liderman — Usuario: ${c.username} · Contraseña: ${c.password}`)}`} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 6, color: C.success, fontWeight: 600 }}><i className="ri-whatsapp-line" style={{ marginRight: 4 }} />Enviar por WhatsApp a {c.telefono}</a>}
              </div>
            ))}
            <button onClick={() => setState({ lastCredentials: null })} style={{ marginTop: 6, width: '100%', padding: 9, border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Listo</button>
          </div>
        </div>
      )}
    </div>
  );
}
