/**
 * Accounts for the demonstration mode (no server configured / reachable).
 * They match the demo users the server creates with SEED_DEMO=true (DEMO_PASSWORD), so the same
 * credentials work in both modes. Real users and passwords live only on the server, hashed.
 */
export const DEMO_PASSWORD = 'Liderman2026';

export const demoAccounts = {
  soc: [{ username: 'hflores', nombres: 'Flores Murillo Harry', perfil: 'Administrador' }],
  mobile: [
    { username: 'lcardenas', rol: 'agente' as const },
    { username: 'jsalas', rol: 'lider' as const },
  ],
};

/** Tolerant of what phone keyboards do: capital first letter, trailing spaces, caps lock. */
export const findDemo = <T extends { username: string }>(list: T[], username: string, password: string) =>
  password.trim().toLowerCase() === DEMO_PASSWORD.toLowerCase() ? list.find(a => a.username === username.trim().toLowerCase()) : undefined;

/** Is the API server reachable? (fast timeout so offline demo logins are not slowed down). */
export async function serverReachable(base: string): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(`${base}/api/health`, { signal: ctrl.signal });
    clearTimeout(t);
    return r.ok && (r.headers.get('content-type') || '').includes('json');
  } catch { return false; }
}
