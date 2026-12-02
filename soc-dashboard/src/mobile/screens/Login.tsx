import { useState } from 'react';
import { C } from '../../lib/theme';
import { useMobile } from '../store';
import { getApiBase, setApiBase } from '../../shared/api';
import { Dialog, field, lbl, primaryBtn } from './M1_ui';

/** Login screen (waves + silhouette), plus offline demo mode and server URL setting for the APK. */
export default function Login() {
  const { login, loginDemo, online } = useMobile();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [server, setServer] = useState(getApiBase());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) { setError('Ingrese usuario y contraseña para continuar.'); return; }
    if (!online) { setError('Sin conexión. El primer ingreso requiere internet; luego la app funciona sin cobertura.'); return; }
    setBusy(true); setError('');
    try { await login(username.trim(), password); }
    catch (err) { setError((err as Error).message === 'Failed to fetch' ? 'No se pudo conectar con el servidor. Verifique la dirección del servidor.' : (err as Error).message); }
    finally { setBusy(false); }
  };

  const box = { display: 'flex', alignItems: 'center', gap: 8, background: C.loginInput, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px' } as const;
  const inp = { border: 'none', background: 'transparent', outline: 'none', color: C.text, fontSize: 16, flex: 1, minWidth: 0 } as const;

  return (
    <div style={{ position: 'relative', minHeight: '100%', background: C.login, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'absolute', inset: 0 }}>
        <svg viewBox="0 0 400 500" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="mwg1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#6A5AE0" /><stop offset="50%" stopColor="#B9B0FF" /><stop offset="100%" stopColor="#6A5AE0" /></linearGradient>
            <linearGradient id="mwg2" x1="100%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="#B9B0FF" /><stop offset="100%" stopColor="#B9B0FF" /></linearGradient>
            <filter id="mwblur"><feGaussianBlur stdDeviation="0.5" /></filter>
          </defs>
          <path d="M -50,120 C 80,60 160,180 260,110 C 340,60 380,20 450,50 L 450,-50 L -50,-50 Z" fill="url(#mwg1)" opacity={0.9} filter="url(#mwblur)" style={{ transformOrigin: '200px 80px', animation: 'waveDriftM1 12s ease-in-out infinite' }} />
          <path d="M -50,60 C 100,110 200,-20 300,40 C 360,80 400,10 450,-10 L 450,-50 L -50,-50 Z" fill="url(#mwg2)" opacity={0.8} filter="url(#mwblur)" style={{ transformOrigin: '200px 50px', animation: 'waveDriftM2 16s ease-in-out infinite' }} />
        </svg>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(11,15,26,0) 30%,#0B0F1A 78%)' }} />
      </div>

      <form onSubmit={submit} style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', padding: '32px 26px', paddingTop: 'calc(32px + env(safe-area-inset-top, 0px))', paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))', maxWidth: 480, width: '100%', margin: '0 auto', boxSizing: 'border-box' }}>
        <div style={{ marginTop: 20, marginBottom: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <img src="/uploads/liderman_sin_fondo.png" alt="Liderman" style={{ height: 26 }} />
            <div style={{ fontSize: 9, letterSpacing: 1.5, color: C.text, opacity: 0.85, marginTop: 6 }}>APP LIDERMAN — ECOSISTEMA DE INFORMACIÓN</div>
          </div>
          <i className="ri-settings-3-line" role="button" aria-label="Servidor" onClick={() => { setServer(getApiBase()); setServerOpen(true); }} style={{ fontSize: 20, color: C.text, opacity: 0.8, cursor: 'pointer', padding: 6 }} />
        </div>

        <div style={{ margin: '40px 0 26px' }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>Bienvenido a<br />App Liderman.</h1>
          <p style={{ margin: '8px 0 0', fontSize: 11.5, color: C.text, opacity: 0.85 }}>Monitoreo, bitácoras y control operativo en un solo ecosistema de información.</p>
        </div>

        <div style={{ background: 'rgba(27,20,64,0.6)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', border: `1px solid ${C.border}`, borderRadius: 16, padding: 20, position: 'relative', overflow: 'hidden' }}>
          <img src="/uploads/pasted-1787502536697-0.png" alt="" style={{ position: 'absolute', bottom: -20, right: -40, height: '120%', opacity: 0.35, pointerEvents: 'none' }} />
          <label htmlFor="m-user" style={{ fontSize: 11, color: C.soft, position: 'relative' }}>Usuario</label>
          <div style={{ ...box, margin: '6px 0 14px', position: 'relative' }}>
            <i className="ri-user-3-line" style={{ color: C.soft }} />
            <input id="m-user" autoCapitalize="none" autoCorrect="off" autoComplete="username" value={username} onChange={e => { setUsername(e.target.value); setError(''); }} placeholder="usuario.liderman" style={inp} />
          </div>
          <label htmlFor="m-pass" style={{ fontSize: 11, color: C.soft, position: 'relative' }}>Contraseña</label>
          <div style={{ ...box, margin: '6px 0 18px', position: 'relative' }}>
            <i className="ri-lock-2-line" style={{ color: C.soft }} />
            <input id="m-pass" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => { setPassword(e.target.value); setError(''); }} placeholder="••••••••" style={inp} />
            <i className={show ? 'ri-eye-off-line' : 'ri-eye-line'} role="button" aria-label="Mostrar contraseña" onClick={() => setShow(v => !v)} style={{ color: C.soft, cursor: 'pointer' }} />
          </div>
          <button type="submit" disabled={busy} style={{ ...primaryBtn(), position: 'relative', fontSize: 13.5 }}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
          {error && <div style={{ marginTop: 10, fontSize: 11, color: C.danger, textAlign: 'center', position: 'relative' }}>{error}</div>}
        </div>

        <div style={{ marginTop: 16, background: 'rgba(29,42,68,0.7)', border: `1px dashed ${C.border}`, borderRadius: 12, padding: 12 }}>
          <div style={{ fontSize: 10.5, color: C.soft, marginBottom: 8, textAlign: 'center' }}>Modo demostración (sin servidor, datos de ejemplo)</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => loginDemo('agente')} style={{ flex: 1, padding: 10, borderRadius: 9, border: `1px solid ${C.border}`, background: C.card, color: C.text, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}><i className="ri-shield-user-line" style={{ marginRight: 5 }} />Agente</button>
            <button type="button" onClick={() => loginDemo('lider')} style={{ flex: 1, padding: 10, borderRadius: 9, border: `1px solid ${C.border}`, background: C.card, color: C.text, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}><i className="ri-user-star-line" style={{ marginRight: 5 }} />Líder Zonal</button>
          </div>
        </div>
        <div style={{ fontSize: 9.5, color: C.soft, opacity: 0.7, textAlign: 'center', marginTop: 18 }}>© 2026 Asevig Liderman Cia. Ltda.</div>
      </form>

      {serverOpen && (
        <Dialog onClose={() => setServerOpen(false)}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Servidor</div>
          <div style={{ fontSize: 11, color: C.soft, marginBottom: 10 }}>Dirección del servidor de App Liderman (ej. https://soc.liderman.com.ec). Déjelo vacío si abrió la app desde el navegador del servidor.</div>
          <label style={lbl}>URL del servidor</label>
          <input value={server} onChange={e => setServer(e.target.value)} placeholder="https://" inputMode="url" autoCapitalize="none" style={{ ...field, background: C.bg }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setServerOpen(false)} style={{ flex: 1, padding: 10, border: `1px solid ${C.border}`, borderRadius: 8, background: 'transparent', color: C.soft, fontSize: 12, cursor: 'pointer' }}>Cancelar</button>
            <button type="button" onClick={() => { setApiBase(server); setServerOpen(false); }} style={{ flex: 1, padding: 10, border: 'none', borderRadius: 8, background: C.primary, color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Guardar</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
