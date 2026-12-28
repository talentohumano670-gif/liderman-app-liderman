import { useEffect, useState } from 'react';
import Login from './Login';
import type { LoginError } from './Login';
import Layout from './Layout';
import { useApp } from './store/AppStore';
import { api, ApiError, login as apiLogin, refreshTokens, setRefreshHandler, setToken, setUnauthorizedHandler, getApiBase, hasConfiguredServer } from './shared/api';
import type { SessionUser } from './shared/api';
import { demoAccounts, findDemo, serverReachable } from './shared/demoAccounts';

const SESSION_KEY = 'app-liderman-soc:session';
interface Saved { token?: string; refreshToken?: string; username: string; demo?: boolean; remember?: boolean }
const store = (remember: boolean) => (remember ? localStorage : sessionStorage);
const readSaved = (): Saved | null => {
  try { const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
};
const clearSaved = () => { try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } };


export default function App() {
  const { connect, disconnect } = useApp();
  const [saved, setSaved] = useState<Saved | null>(readSaved);
  const [ready, setReady] = useState(false);

  const logout = () => {
    if (readSaved()?.token) api('/auth/logout', { body: {} }).catch(() => {});
    clearSaved(); setToken(null); disconnect(); setSaved(null);
  };

  useEffect(() => {
    setUnauthorizedHandler(logout);
    // Renew the 15-minute access token with the rotating refresh token.
    setRefreshHandler(async () => {
      const cur = readSaved();
      if (!cur?.refreshToken) return false;
      try {
        const r = await refreshTokens(cur.refreshToken);
        setToken(r.token);
        const next = { ...cur, token: r.token, refreshToken: r.refreshToken };
        try { store(!!cur.remember).setItem(SESSION_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return true;
      } catch { return false; }
    });
    (async () => {
      const s = readSaved();
      if (s?.token) {
        setToken(s.token);
        try { const { user } = await api<{ user: SessionUser }>('/auth/me'); await connect(user); }
        catch { logout(); }
      }
      setReady(true);
    })();
    return () => { setUnauthorizedHandler(null); setRefreshHandler(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Returns an error message, or null on success. */
  /** Returns null on success, or an error (with requires2fa when the account needs its verification code). */
  const login = async (username: string, password: string, remember: boolean, otp?: string): Promise<LoginError | null> => {
    if (await serverReachable(getApiBase())) {
      try {
        const r = await apiLogin(username, password, { canal: 'web', deviceLabel: `SOC web · ${navigator.platform || 'navegador'}`, ...(otp ? { otp } : {}) });
        if (r.user.tipo === 'liderman' && r.user.perfil === 'Agente') {
          setToken(r.token); await api('/auth/logout', { body: {} }).catch(() => {}); setToken(null);
          return { error: 'Los agentes ingresan desde la app celular.' };
        }
        setToken(r.token);
        await connect(r.user);
        const s = { token: r.token, refreshToken: r.refreshToken, username: r.user.username, remember };
        try { store(remember).setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ }
        setSaved(s);
        return null;
      } catch (e) {
        const requires2fa = e instanceof ApiError && !!(e.body as { requires2fa?: boolean } | undefined)?.requires2fa;
        return { error: (e as Error).message, requires2fa };
      }
    }
    // A copy tied to a real server never falls back to demo mode.
    if (hasConfiguredServer()) return { error: 'No se pudo conectar con el servidor. Verifique su conexión a internet e intente de nuevo.' };
    // No server: demo mode with the design's data, demo accounts only.
    const demo = findDemo(demoAccounts.soc, username, password);
    if (!demo) return { error: 'Usuario o contraseña incorrectos.' };
    const s = { username: demo.username, demo: true };
    try { store(remember).setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ }
    setSaved(s);
    return null;
  };

  if (!ready) return null;
  return saved ? <Layout onLogout={logout} /> : <Login onLogin={login} />;
}
