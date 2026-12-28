import { asset } from './lib/asset';
import { useState } from 'react';
import { C } from './lib/theme';

export interface LoginError { error: string; requires2fa?: boolean }

/** Login screen ported from Login.dc.html: form panel with silhouette + animated waves. Second step asks the 2FA code. */
export default function Login({ onLogin }: { onLogin: (username: string, password: string, remember: boolean, otp?: string) => Promise<LoginError | null> }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [showError, setShowError] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [step2, setStep2] = useState(false);
  const [otp, setOtp] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) { setShowError(true); return; }
    if (step2 && !otp.trim()) { setError(useRecovery ? 'Ingrese un código de recuperación.' : 'Ingrese el código de 6 dígitos de su aplicación de autenticación.'); return; }
    setBusy(true); setError('');
    const err = await onLogin(username.trim(), password, remember, step2 ? otp.trim() : undefined);
    setBusy(false);
    if (!err) return;
    if (err.requires2fa && !step2) { setStep2(true); setError(''); return; }
    if (err.requires2fa) setOtp('');
    setError(err.error);
  };
  const resetStep2 = () => { setStep2(false); setOtp(''); setUseRecovery(false); setError(''); };
  const field = { display: 'flex', alignItems: 'center', gap: 8, background: C.loginInput, border: `1px solid ${C.border}`, borderRadius: 10, padding: '10px 12px' } as const;
  const inp = { border: 'none', background: 'transparent', outline: 'none', color: C.text, fontSize: 13, flex: 1 } as const;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.login, padding: 32, boxSizing: 'border-box' }}>
      <div style={{ width: '100%', maxWidth: 980, background: C.login, borderRadius: 20, overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,.5)', display: 'flex', flexWrap: 'wrap', minHeight: 520 }}>
        <form onSubmit={submit} style={{ width: 340, maxWidth: '100%', flexShrink: 0, display: 'flex', flexDirection: 'column', padding: '40px 36px', position: 'relative', overflow: 'hidden', background: 'rgba(27,20,64,0.18)', backdropFilter: 'blur(2px)', boxSizing: 'border-box' }}>
          <img src={asset('/uploads/pasted-1787412769403-0.png')} alt="" style={{ position: 'absolute', bottom: -30, right: -60, height: '105%', opacity: 0.14, pointerEvents: 'none' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 56 }}>
            <img src={asset('/uploads/liderman_sin_fondo.png')} alt="Liderman" style={{ height: 30 }} />
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', position: 'relative' }}>
            <div style={{ fontSize: 12, color: C.soft, letterSpacing: 1, marginBottom: 6 }}>APP LIDERMAN</div>
            <h2 style={{ margin: '0 0 28px', fontSize: 22, fontWeight: 700, color: C.text }}>Ingreso a la plataforma</h2>

            <label htmlFor="login-user" style={{ fontSize: 11, color: C.soft }}>Usuario</label>
            <div style={{ ...field, margin: '6px 0 16px' }}>
              <i className="ri-user-3-line" style={{ color: C.soft }} />
              <input id="login-user" autoComplete="username" value={username} onChange={e => { setUsername(e.target.value); setShowError(false); setError(''); if (step2) resetStep2(); }} placeholder="usuario.liderman" style={inp} />
            </div>

            <label htmlFor="login-pass" style={{ fontSize: 11, color: C.soft }}>Contraseña</label>
            <div style={{ ...field, margin: '6px 0 8px' }}>
              <i className="ri-lock-2-line" style={{ color: C.soft }} />
              <input id="login-pass" autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={e => { setPassword(e.target.value); setShowError(false); setError(''); if (step2) resetStep2(); }} placeholder="••••••••" style={inp} />
              <i className={showPassword ? 'ri-eye-off-line' : 'ri-eye-line'} onClick={() => setShowPassword(v => !v)} style={{ color: C.soft, cursor: 'pointer' }} aria-label="Mostrar contraseña" />
            </div>

            {step2 && (
              <div style={{ margin: '10px 0 4px' }}>
                <label htmlFor="login-otp" style={{ fontSize: 11, color: C.soft }}>{useRecovery ? 'Código de recuperación' : 'Código de verificación (2 pasos)'}</label>
                <div style={{ ...field, margin: '6px 0 6px' }}>
                  <i className="ri-shield-keyhole-line" style={{ color: C.soft }} />
                  <input id="login-otp" autoFocus autoComplete="one-time-code" inputMode={useRecovery ? 'text' : 'numeric'} maxLength={useRecovery ? 11 : 6}
                    value={otp} onChange={e => { setOtp(useRecovery ? e.target.value.toUpperCase() : e.target.value.replace(/\D/g, '')); setError(''); }}
                    placeholder={useRecovery ? 'XXXXX-XXXXX' : '000000'} style={{ ...inp, letterSpacing: useRecovery ? 1 : 4 }} />
                </div>
                <div style={{ fontSize: 10.5, color: C.soft, lineHeight: 1.4 }}>
                  {useRecovery ? 'Cada código de recuperación sirve una sola vez.' : 'Abra Google Authenticator o Microsoft Authenticator y escriba el código de App Liderman.'}
                  {' '}<a href="#" onClick={e => { e.preventDefault(); setUseRecovery(v => !v); setOtp(''); setError(''); }} style={{ fontSize: 10.5 }}>{useRecovery ? 'Usar el código de la aplicación' : 'Usar código de recuperación'}</a>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22, marginTop: step2 ? 10 : 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: C.soft, cursor: 'pointer' }}>
                <input type="checkbox" checked={remember} onChange={() => setRemember(v => !v)} />Recordarme
              </label>
              <a href="#" onClick={e => e.preventDefault()} style={{ fontSize: 11 }}>¿Olvidó su contraseña?</a>
            </div>

            <button type="submit" disabled={busy} style={{ opacity: busy ? 0.7 : 1,  width: '100%', padding: 12, border: 'none', borderRadius: 10, background: C.primary, color: '#fff', fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>{busy ? 'Verificando…' : step2 ? 'Verificar e ingresar' : 'Ingresar'}</button>
            {showError && <div style={{ marginTop: 12, fontSize: 11.5, color: C.danger, textAlign: 'center' }}>Ingrese usuario y contraseña para continuar.</div>}
            {error && <div role="alert" style={{ marginTop: 12, fontSize: 11.5, color: C.danger, textAlign: 'center' }}>{error}</div>}
          </div>
          <div style={{ fontSize: 10, color: C.soft, textAlign: 'center', position: 'relative' }}>© 2026 Asevig Liderman Cia. Ltda.</div>
        </form>

        <div style={{ flex: 1, minWidth: 280, minHeight: 360, position: 'relative', overflow: 'hidden', background: C.login }}>
          <svg viewBox="0 0 600 700" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="wg1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#6A5AE0" /><stop offset="50%" stopColor="#B9B0FF" /><stop offset="100%" stopColor="#6A5AE0" /></linearGradient>
              <linearGradient id="wg2" x1="100%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="#B9B0FF" /><stop offset="100%" stopColor="#B9B0FF" /></linearGradient>
              <linearGradient id="wg3" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" stopColor="#B9B0FF" /><stop offset="100%" stopColor="#6A5AE0" /></linearGradient>
              <filter id="wblur"><feGaussianBlur stdDeviation="0.5" /></filter>
            </defs>
            <path d="M -50,420 C 100,340 180,520 320,440 C 460,360 500,220 650,260 L 650,750 L -50,750 Z" fill="url(#wg1)" filter="url(#wblur)" style={{ transformOrigin: '300px 500px', animation: 'waveDrift1 12s ease-in-out infinite' }} />
            <path d="M -50,300 C 120,380 220,180 360,260 C 480,330 520,180 650,150 L 650,750 L -50,750 Z" fill="url(#wg2)" opacity={0.9} filter="url(#wblur)" style={{ transformOrigin: '300px 450px', animation: 'waveDrift2 16s ease-in-out infinite' }} />
            <path d="M -50,500 C 150,460 250,620 400,540 C 500,490 560,600 650,560 L 650,750 L -50,750 Z" fill="url(#wg3)" opacity={0.8} filter="url(#wblur)" style={{ transformOrigin: '300px 550px', animation: 'waveDrift3 20s ease-in-out infinite' }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,rgba(5,7,13,0) 45%,rgba(5,7,13,.7))' }} />
          <div style={{ position: 'absolute', bottom: 40, left: 40, right: 40 }}>
            <div style={{ width: 40, height: 3, background: C.primary, marginBottom: 14, borderRadius: 2, animation: 'glowPulse 3s ease-in-out infinite' }} />
            <h1 style={{ margin: 0, fontSize: 34, fontWeight: 800, color: '#fff', lineHeight: 1.15 }}>Bienvenido a<br />App Liderman.</h1>
            <p style={{ margin: '12px 0 0', fontSize: 12.5, color: C.text, maxWidth: 340 }}>Monitoreo, bitácoras y control operativo en un solo ecosistema de información.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
