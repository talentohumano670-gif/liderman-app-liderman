import { useEffect, useState } from 'react';
import { useApp } from './store/AppStore';
import { menuDefs } from './lib/constants';
import type { View } from './lib/constants';
import { C } from './lib/theme';
import { QrModal } from './components/QrModal';
import { modules } from './modules';

/** SOC shell: sidebar navigation, top bar (title, sync clock, user menu) and the active module. */
export default function Layout({ onLogout }: { onLogout: () => void }) {
  const { state, setState } = useApp();
  const view: View = state.view || 'monitor';
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString('es-EC'));
  const [userMenu, setUserMenu] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setClock(new Date().toLocaleTimeString('es-EC')), 1000);
    return () => clearInterval(t);
  }, []);

  const setView = (v: View) => { setState({ view: v }); setNavOpen(false); };
  const title = menuDefs.find(m => m.view === view)?.label || '';
  const Active = modules[view];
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
          <img src="/uploads/liderman_sin_fondo.png" alt="Liderman" style={{ height: 34 }} />
          <div style={{ fontSize: 9, letterSpacing: 2, color: C.soft, marginTop: 2 }}>APP LIDERMAN — ECOSISTEMA DE INFORMACIÓN</div>
        </div>

        <div style={{ padding: '18px 16px', textAlign: 'center', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: `linear-gradient(135deg,${C.primary},${C.border})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18, margin: '0 auto 8px', border: `2px solid ${C.border}` }}>HF</div>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Harry Flores</div>
          <div style={{ fontSize: 11, color: C.muted }}>SOC Administrator</div>
        </div>

        <nav style={{ padding: '10px 8px', flex: 1 }}>
          {menuDefs.map(m => {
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
          <img src="/uploads/Flag_of_Ecuador.svg.png" alt="Ecuador" style={{ height: 20, borderRadius: 2, boxShadow: `0 0 0 1px ${C.border}` }} />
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
              <span className="soc-sync" style={{ fontSize: 12, fontWeight: 700 }}>FLORES MURILLO HARRY</span>
              <i className="ri-arrow-down-s-line" style={{ color: C.muted }} />
              {userMenu && (
                <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 6, minWidth: 150, boxShadow: '0 8px 20px rgba(0,0,0,.4)', zIndex: 20 }}>
                  <div onClick={onLogout} style={{ padding: '8px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, color: C.danger }}><i className="ri-logout-box-line" />Cerrar Sesión</div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="soc-main" style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
          <Active />
        </main>
      </div>
      <QrModal />
    </div>
  );
}
