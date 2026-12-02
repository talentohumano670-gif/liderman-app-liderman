import { enablePush, pushSupported } from './push';
import { asset } from '../lib/asset';
import { useEffect, useRef, useState } from 'react';
import { C } from '../lib/theme';
import { isLider, useMobile } from './store';
import { startGps, stopGps } from './gps';
import Login from './screens/Login';
import QrVisita from './screens/QrVisita';
import { screens, sheetBitacoras } from './screens';
import type { Screen } from './screens';
import { NAV_H, SAFE_BOTTOM } from './screens/M1_ui';

interface BeforeInstallPromptEvent extends Event { prompt(): Promise<void> }

/** Mobile shell: login gate, sync banner, active screen, role-based bottom navigation and bitácoras sheet. */
export default function MobileApp() {
  const { session, online, syncing, queue, rejected, dismissRejected, demo } = useMobile();
  const [screen, setScreen] = useState<Screen>('home');
  const [sheet, setSheet] = useState(false);
  const [qrVisita, setQrVisita] = useState(false);
  const [synced, setSynced] = useState(0);
  const mainRef = useRef<HTMLDivElement>(null);
  const prevPending = useRef(queue.length);

  // GPS route tracking while logged in (not in demo).
  useEffect(() => {
    if (session && !demo) { startGps(); return () => stopGps(); }
  }, [session, demo]);

  // Back to home on logout/login.
  useEffect(() => { setScreen('home'); setSheet(false); setQrVisita(false); }, [session?.user.id]);

  // "N registro(s) sincronizado(s)" confirmation after the queue drains.
  useEffect(() => {
    if (prevPending.current > 0 && queue.length === 0 && online && !demo) { setSynced(prevPending.current); const t = setTimeout(() => setSynced(0), 3000); prevPending.current = 0; return () => clearTimeout(t); }
    prevPending.current = Math.max(prevPending.current, queue.length);
  }, [queue.length, online, demo]);

  // Android hardware back: return to Inicio instead of closing the app.
  useEffect(() => {
    const onPop = () => { setSheet(false); setQrVisita(false); setScreen('home'); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = (s: string) => {
    if (s === 'qr-visita') { setQrVisita(true); return; }
    if (!(s in screens)) return;
    setSheet(false);
    if (s !== 'home' && screen === 'home') history.pushState({ s }, '');
    setScreen(s as Screen);
    mainRef.current?.scrollTo(0, 0);
  };

  if (!session) {
    return (
      <div style={{ height: '100dvh', overflowY: 'auto', background: C.login }}>
        <Login />
        <InstallHint />
      </div>
    );
  }

  const lider = isLider(session.user);
  const Active = screens[screen] || screens.home;
  const pending = queue.length;
  const banner = !online
    ? { color: C.warning, text: `Sin conexión — ${pending} registro${pending === 1 ? '' : 's'} guardado${pending === 1 ? '' : 's'} en el celular` }
    : syncing ? { color: C.primary, text: `Sincronizando ${pending} registro(s) con el SOC...` }
    : demo ? { color: C.soft, text: `Modo demostración — los registros quedan solo en este celular${pending ? ` (${pending})` : ''}` }
    : pending ? { color: C.warning, text: `${pending} registro(s) pendiente(s) de sincronizar` }
    : synced ? { color: C.success, text: `${synced} registro(s) sincronizado(s) con el SOC` } : null;

  const tab = (key: string, icon: string, label: string, onClick: () => void, activeColor: string = C.primary) => {
    const active = screen === key;
    return (
      <button key={key} onClick={onClick} style={{ background: 'none', border: 'none', textAlign: 'center', cursor: 'pointer', padding: '6px 8px', minWidth: 56 }}>
        <i className={icon} style={{ fontSize: 19, color: active ? activeColor : C.soft }} />
        <div style={{ fontSize: 8.5, color: active ? activeColor : C.soft, marginTop: 2 }}>{label}</div>
      </button>
    );
  };

  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: C.bg, color: C.text, paddingTop: 'env(safe-area-inset-top, 0px)', boxSizing: 'border-box' }}>
      {banner && <div style={{ flexShrink: 0, zIndex: 50, padding: '7px 14px', textAlign: 'center', fontSize: 10.5, fontWeight: 700, background: banner.color, color: C.bg }}>{banner.text}</div>}
      {rejected.length > 0 && (
        <div style={{ flexShrink: 0, padding: '8px 14px', background: `${C.danger}26`, borderBottom: `1px solid ${C.danger}`, fontSize: 10.5, color: C.danger, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <i className="ri-error-warning-line" />
          <div style={{ flex: 1 }}>{rejected.slice(0, 3).map((r, i) => <div key={i}>El SOC rechazó un registro ({r.tipo}): {r.error}</div>)}</div>
          <i className="ri-close-line" role="button" aria-label="Descartar" onClick={dismissRejected} style={{ fontSize: 16, cursor: 'pointer' }} />
        </div>
      )}

      <div ref={mainRef} style={{ flex: 1, overflowY: 'auto', position: 'relative', WebkitOverflowScrolling: 'touch' }}>
        <Active go={go} />
      </div>

      {lider && screen === 'home' && (
        <button onClick={() => setQrVisita(true)} aria-label="Escanear QR de visita" style={{ position: 'fixed', bottom: `calc(${NAV_H + 20}px + ${SAFE_BOTTOM})`, right: 20, width: 50, height: 50, borderRadius: '50%', background: C.primary, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(0,0,0,.4)', cursor: 'pointer', zIndex: 20 }}>
          <i className="ri-qr-scan-2-line" style={{ fontSize: 22, color: '#fff' }} />
        </button>
      )}

      <nav style={{ flexShrink: 0, height: `calc(${NAV_H}px + ${SAFE_BOTTOM})`, paddingBottom: SAFE_BOTTOM, boxSizing: 'border-box', background: C.card, borderTop: `1px solid ${C.border}`, borderRadius: '26px 26px 0 0', display: 'flex', alignItems: 'center', justifyContent: 'space-around', position: 'relative', boxShadow: '0 -6px 18px rgba(0,0,0,.25)', zIndex: 40 }}>
        {tab('home', 'ri-home-5-line', 'Inicio', () => go('home'))}
        {lider ? (
          <>
            {tab('empresas', 'ri-building-4-line', 'Empresas', () => go('empresas'))}
            {tab('incidencias-zonal', 'ri-error-warning-line', 'Incidencias', () => go('incidencias-zonal'), C.danger)}
            {tab('liderbot', 'ri-robot-2-line', 'Liderbot', () => go('liderbot'), C.success)}
          </>
        ) : (
          <>
            {tab('general', 'ri-book-2-line', 'General', () => go('general'))}
            <button onClick={() => setSheet(v => !v)} aria-label="Bitácoras" style={{ width: 52, height: 52, borderRadius: '50%', background: C.primary, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: -28, boxShadow: '0 6px 16px rgba(0,0,0,.4)', cursor: 'pointer' }}>
              <i className="ri-apps-2-fill" style={{ fontSize: 22, color: '#fff' }} />
            </button>
            {tab('liderbot', 'ri-robot-2-line', 'Liderbot', () => go('liderbot'), C.success)}
            {tab('perfil', 'ri-user-3-line', 'Perfil', () => go('perfil'))}
          </>
        )}
      </nav>

      {sheet && (
        <div onClick={() => setSheet(false)} style={{ position: 'fixed', inset: 0, bottom: `calc(${NAV_H - 4}px + ${SAFE_BOTTOM})`, background: 'rgba(0,0,0,.6)', zIndex: 35, display: 'flex', alignItems: 'flex-end' }}>
          <div onClick={e => e.stopPropagation()} style={{ width: '100%', background: C.bg, borderRadius: '20px 20px 0 0', padding: 18, boxSizing: 'border-box' }}>
            <div style={{ width: 36, height: 4, background: C.border, borderRadius: 2, margin: '0 auto 16px' }} />
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 14, color: '#fff' }}>Bitácoras del Aplicativo</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
              {sheetBitacoras.map(b => (
                <div key={b.key} role="button" onClick={() => go(b.key)} style={{ textAlign: 'center', cursor: 'pointer' }}>
                  <div style={{ width: 52, height: 52, borderRadius: 14, background: `${b.color}26`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 6px' }}><i className={b.icon} style={{ fontSize: 22, color: b.color }} /></div>
                  <div style={{ fontSize: 10, color: C.text }}>{b.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {qrVisita && <QrVisita onClose={() => setQrVisita(false)} />}
      {!demo && <PushHint />}
    </div>
  );
}

/** "Activar notificaciones" (avisos del Feed de Impacto, alertas). Must be triggered by a tap (iOS requirement). */
function PushHint() {
  const [state, setState] = useState(() => {
    try { return pushSupported() && Notification.permission === 'default' && localStorage.getItem('m:pushHint') !== 'x' ? 'show' : 'hide'; } catch { return 'hide'; }
  });
  if (state !== 'show') return null;
  const close = () => { setState('hide'); try { localStorage.setItem('m:pushHint', 'x'); } catch { /* ignore */ } };
  return (
    <div style={{ position: 'fixed', left: 12, right: 12, top: 'calc(56px + env(safe-area-inset-top, 0px))', zIndex: 90, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 8px 24px rgba(0,0,0,.5)' }}>
      <i className="ri-notification-3-line" style={{ fontSize: 22, color: C.primary }} />
      <div style={{ flex: 1, fontSize: 11, color: C.text }}><strong>Activar notificaciones</strong><div style={{ color: C.soft, fontSize: 10.5 }}>Reciba avisos y alertas del SOC al instante.</div></div>
      <button onClick={async () => { await enablePush(); close(); }} style={{ padding: '7px 12px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>Activar</button>
      <i className="ri-close-line" role="button" aria-label="Cerrar" onClick={close} style={{ color: C.soft, fontSize: 18, cursor: 'pointer' }} />
    </div>
  );
}

/** "Instalar app": native prompt on Android/Chrome, instructions on iOS Safari. Hidden once installed or inside the APK. */
function InstallHint() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [closed, setClosed] = useState(() => { try { return localStorage.getItem('m:installHint') === 'x'; } catch { return false; } });
  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setEvt(e as BeforeInstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone || 'Capacitor' in window;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (standalone || closed || (!evt && !ios)) return null;
  const close = () => { setClosed(true); try { localStorage.setItem('m:installHint', 'x'); } catch { /* ignore */ } };
  return (
    <div style={{ position: 'fixed', left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', zIndex: 100, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 8px 24px rgba(0,0,0,.5)' }}>
      <img src={asset('/icons/icon-192.png')} alt="" style={{ width: 34, height: 34, borderRadius: 8 }} />
      <div style={{ flex: 1, fontSize: 11, color: C.text }}>
        <strong>Instalar App Liderman</strong>
        <div style={{ color: C.soft, fontSize: 10.5 }}>{evt ? 'Úsela como app, también sin conexión.' : <>Toque <i className="ri-share-box-line" /> Compartir → "Agregar a pantalla de inicio".</>}</div>
      </div>
      {evt && <button onClick={async () => { await evt.prompt(); close(); }} style={{ padding: '7px 12px', border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}>Instalar</button>}
      <i className="ri-close-line" role="button" aria-label="Cerrar" onClick={close} style={{ color: C.soft, fontSize: 18, cursor: 'pointer' }} />
    </div>
  );
}
