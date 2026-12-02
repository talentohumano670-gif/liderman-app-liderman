import { useState } from 'react';
import Login from './Login';
import Layout from './Layout';

const SESSION_KEY = 'app-liderman-soc:session';
const readSession = () => { try { return sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY); } catch { return null; } };

/** Demo auth gate: any non-empty user/password enters the SOC (as in the prototype). */
export default function App() {
  const [user, setUser] = useState<string | null>(readSession);
  const login = (username: string, remember: boolean) => {
    try { (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, username); } catch { /* ignore */ }
    setUser(username);
  };
  const logout = () => {
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    setUser(null);
  };
  return user ? <Layout onLogout={logout} /> : <Login onLogin={login} />;
}
