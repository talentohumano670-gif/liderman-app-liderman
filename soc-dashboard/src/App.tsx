import { useEffect, useState } from 'react';
import Login from './Login';
import Layout from './Layout';
import { useApp } from './store/AppStore';
import { api, login as apiLogin, setToken, setUnauthorizedHandler } from './shared/api';
import type { SessionUser } from './shared/api';
import { demoAccounts, findDemo, serverReachable } from './shared/demoAccounts';

const SESSION_KEY = 'app-liderman-soc:session';
interface Saved { token?: string; username: string; demo?: boolean }
const store = (remember: boolean) => (remember ? localStorage : sessionStorage);
const readSaved = (): Saved | null => {
  try { const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
};
const clearSaved = () => { try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } };


export default function App() {
  const { connect, disconnect } = useApp();
  const [saved, setSaved] = useState<Saved | null>(readSaved);
  const [ready, setReady] = useState(false);

  const logout = () => { clearSaved(); setToken(null); disconnect(); setSaved(null); };

  useEffect(() => {
    setUnauthorizedHandler(logout);
    (async () => {
      const s = readSaved();
      if (s?.token) {
        setToken(s.token);
        try { const { user } = await api<{ user: SessionUser }>('/auth/me'); await connect(user); }
        catch { logout(); }
      }
      setReady(true);
    })();
    return () => setUnauthorizedHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Returns an error message, or null on success. */
  const login = async (username: string, password: string, remember: boolean): Promise<string | null> => {
    if (await serverReachable('')) {
      try {
        const r = await apiLogin(username, password);
        if (r.user.tipo === 'liderman' && r.user.perfil === 'Agente') return 'Los agentes ingresan desde la app celular.';
        setToken(r.token);
        await connect(r.user);
        const s = { token: r.token, username: r.user.username };
        try { store(remember).setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ }
        setSaved(s);
        return null;
      } catch (e) {
        return (e as Error).message;
      }
    }
    // No server: demo mode with the design's data, demo accounts only.
    const demo = findDemo(demoAccounts.soc, username, password);
    if (!demo) return 'Usuario o contraseña incorrectos.';
    const s = { username: demo.username, demo: true };
    try { store(remember).setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ }
    setSaved(s);
    return null;
  };

  if (!ready) return null;
  return saved ? <Layout onLogout={logout} /> : <Login onLogin={login} />;
}
