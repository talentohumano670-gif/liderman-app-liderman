/**
 * Mobile app state: session, cached bootstrap data, and the offline-first sync queue.
 *
 * Every record the agent captures goes through `enqueue()`: it is written to IndexedDB first (so nothing is
 * lost without coverage, or if the app is closed), shown immediately in the UI, and sent to the server in
 * batches whenever there is connectivity. Operations carry a uuid, so re-sending after a flaky connection
 * never duplicates a record on the server.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { get, set, del } from 'idb-keyval';
import { disablePush, refreshPushSubscription } from './push';
import { api, ApiError, setToken, setUnauthorizedHandler, setRefreshHandler, refreshTokens, subscribeStream } from '../shared/api';
import type { SessionUser } from '../shared/api';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export type OpTipo = 'visita' | 'vehiculo' | 'empleado' | 'asistencia' | 'incidencia' | 'consigna' | 'ronda' | 'visita_zonal' | 'alerta' | 'perfil';
export type OpAction = 'create' | 'salida' | 'revisar' | 'finalizar';
export interface QueuedOp { uuid: string; tipo: OpTipo; action: OpAction; ref?: string; data: Json; at: string; error?: string }

/** Shape of GET /api/mobile/bootstrap (see server/src/routes.ts). */
export interface Bootstrap {
  user: SessionUser; serverTime: string;
  cliente: { id: number; nombre: string; lat: string; lng: string; logo: string } | null;
  unidad: Json | null; horario: Json | null;
  catalogo: { categorias: Json[]; areas: Json[] };
  eventos: Json[]; colaboradores: Json[];
  enSede: { visitas: Json[]; vehiculos: Json[]; empleados: Json[] };
  asistenciaActiva: Json | null; consignas: Json[]; rondas: Json[]; incidencias: Json[];
  zonal: Json[]; numeroAdmin: string;
  liderbotNumero?: string; asistenciaHistorial?: Json[];
}

interface Session { token: string; refreshToken?: string; user: SessionUser; demo?: boolean }

/** Stable id for this installation, sent at login so the SOC can list and revoke sessions per device. */
async function deviceId() {
  let id = await get<string>('m:deviceId');
  if (!id) { id = crypto.randomUUID(); await set('m:deviceId', id); }
  return id;
}
const deviceLabel = () => {
  const ua = navigator.userAgent;
  const m = ua.match(/Android [\d.]+;[^;)]*|iPhone OS [\d_]+|iPad/);
  return `${'Capacitor' in window ? 'App Android' : 'Navegador'} · ${m ? m[0].replace(/_/g, '.') : ua.slice(0, 60)}`;
};

interface MobileCtx {
  session: Session | null;
  boot: Bootstrap | null;
  online: boolean;
  syncing: boolean;
  queue: QueuedOp[];
  /** Messages for operations the server rejected (e.g. missing permission). */
  rejected: QueuedOp[];
  login(username: string, password: string): Promise<void>;
  /** Start the offline demo (no server) as an agent or a Líder Zonal. */
  loginDemo(rol: 'agente' | 'lider'): Promise<void>;
  demo: boolean;
  logout(): Promise<void>;
  /** Queue an operation; returns its uuid (use it as `ref` for a later salida/revisar/finalizar). */
  enqueue(tipo: OpTipo, action: OpAction, data: Json, ref?: string): string;
  /** Pending (not yet synced) operations of a type/action, newest first — render them optimistically. */
  pending(tipo: OpTipo, action?: OpAction): QueuedOp[];
  /** True if a salida/finalizar for `ref` is queued or the server record is already closed. */
  hasPendingUpdate(ref: string, action: OpAction): boolean;
  refresh(): Promise<void>;
  syncNow(): Promise<void>;
  dismissRejected(): void;
}

const Ctx = createContext<MobileCtx | null>(null);
const K = { session: 'm:session', boot: 'm:boot', queue: 'm:queue', rejected: 'm:rejected' };
export const isLider = (u?: SessionUser | null) => !!u && ['Líder Zonal', 'Supervisor', 'Coordinador'].includes(u.perfil);

export function MobileProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [queue, setQueue] = useState<QueuedOp[]>([]);
  const [rejected, setRejected] = useState<QueuedOp[]>([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const queueRef = useRef<QueuedOp[]>([]);
  const syncingRef = useRef(false);
  const retryDelay = useRef(5000);
  const retryTimer = useRef<number | undefined>(undefined);
  const syncNowRef = useRef<() => Promise<void>>(async () => {});

  const saveQueue = useCallback(async (q: QueuedOp[]) => { queueRef.current = q; setQueue(q); await set(K.queue, q); }, []);

  // Restore persisted state.
  useEffect(() => {
    (async () => {
      const [s, b, q, r] = await Promise.all([get<Session>(K.session), get<Bootstrap>(K.boot), get<QueuedOp[]>(K.queue), get<QueuedOp[]>(K.rejected)]);
      if (s) { setToken(s.token); setSession(s); }
      if (b) setBoot(b);
      queueRef.current = q || []; setQueue(q || []);
      setRejected(r || []);
      setReady(true);
    })();
  }, []);

  const refresh = useCallback(async () => {
    if (!navigator.onLine || !session || session.demo) return;
    try {
      const b = await api<Bootstrap>('/mobile/bootstrap');
      setBoot(b); await set(K.boot, b);
    } catch { /* keep cached data */ }
  }, [session]);

  const syncNow = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine || !session || session.demo || !queueRef.current.length) return;
    syncingRef.current = true; setSyncing(true);
    try {
      while (queueRef.current.length && navigator.onLine) {
        const batch = queueRef.current.slice(0, 20);
        const { results } = await api<{ results: { uuid: string; action: string; status: string; error?: string }[] }>('/sync', {
          body: { ops: batch.map(({ error: _e, ...op }) => op) },
        });
        const done = new Set<string>();
        const newlyRejected: QueuedOp[] = [];
        for (const r of results) {
          const op = batch.find(o => o.uuid === r.uuid && o.action === r.action);
          if (!op) continue;
          if (r.status === 'ok' || r.status === 'duplicate') done.add(`${op.uuid}:${op.action}`);
          else if (r.status === 'rejected') { done.add(`${op.uuid}:${op.action}`); newlyRejected.push({ ...op, error: r.error }); }
        }
        if (newlyRejected.length) setRejected(prev => { const n = [...newlyRejected, ...prev].slice(0, 50); set(K.rejected, n); return n; });
        await saveQueue(queueRef.current.filter(o => !done.has(`${o.uuid}:${o.action}`)));
        if (!done.size) break; // server errors: retry later
      }
      await refresh();
      retryDelay.current = 5000;
    } catch (e) {
      // Signal without internet, timeouts, server down: retry soon with backoff (5 s → 10 → 20 → 30 s max).
      if (!(e instanceof ApiError) || e.status >= 500) {
        window.clearTimeout(retryTimer.current);
        retryTimer.current = window.setTimeout(() => syncNowRef.current(), retryDelay.current);
        retryDelay.current = Math.min(retryDelay.current * 2, 30000);
      }
    } finally {
      syncingRef.current = false; setSyncing(false);
    }
  }, [session, saveQueue, refresh]);

  syncNowRef.current = syncNow;

  // Connectivity + periodic retry + live refresh.
  useEffect(() => {
    const up = () => { setOnline(true); syncNow(); };
    const down = () => setOnline(false);
    const vis = () => document.visibilityState === 'visible' && syncNow().then(refresh);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    document.addEventListener('visibilitychange', vis);
    const t = window.setInterval(() => syncNow(), 20000);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); document.removeEventListener('visibilitychange', vis); clearInterval(t); };
  }, [syncNow, refresh]);

  useEffect(() => {
    if (!session || session.demo) return;
    // Opening the app with a session marks the user as active in the SOC's Radar Operativo.
    // Mark the user active in the SOC Radar right away, then again with the position once GPS answers.
    api('/presence', { body: { estado: 'activo' } }).catch(() => {});
    import('./gps').then(({ currentPosition }) => currentPosition()).then(pos => {
      if (pos) api('/presence', { body: { estado: 'activo', ...pos } }).catch(() => {});
    });
    refreshPushSubscription();
    refresh().then(() => syncNow());
    let timer: number | undefined;
    const unsub = subscribeStream(() => { window.clearTimeout(timer); timer = window.setTimeout(refresh, 800); });
    return () => { unsub(); window.clearTimeout(timer); };
  }, [session, refresh, syncNow]);

  const loggingOut = useRef(false);
  const logout = useCallback(async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
    // The queue is kept on purpose: unsynced records are sent after the next login.
    if (session?.demo) await saveQueue([]); // demo records are local only
    else if (navigator.onLine) {
      // Closing the session marks the user as inactive in the SOC (best effort, 4 s max).
      const closeOnServer = async () => {
        await disablePush().catch(() => {});
        await api('/presence', { body: { estado: 'inactivo' } }).catch(() => {});
        await api('/auth/logout', { body: {} }).catch(() => {});
      };
      await Promise.race([closeOnServer(), new Promise(r => setTimeout(r, 4000))]);
    }
    setToken(null); setSession(null); setBoot(null);
    await Promise.all([del(K.session), del(K.boot)]);
    } finally { loggingOut.current = false; }
  }, [session, saveQueue]);

  useEffect(() => { setUnauthorizedHandler(() => { logout(); }); return () => setUnauthorizedHandler(null); }, [logout]);

  // Renew the 15-minute access token with the rotating refresh token.
  const sessionRef = useRef(session);
  sessionRef.current = session;
  useEffect(() => {
    setRefreshHandler(async () => {
      const cur = sessionRef.current;
      if (!cur?.refreshToken || !navigator.onLine) return false;
      try {
        const r = await refreshTokens(cur.refreshToken);
        setToken(r.token);
        const next = { ...cur, token: r.token, refreshToken: r.refreshToken, user: r.user };
        sessionRef.current = next;
        setSession(next); await set(K.session, next);
        return true;
      } catch { return false; }
    });
    return () => setRefreshHandler(null);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const r = await (await import('../shared/api')).login(username, password, { deviceId: await deviceId(), deviceLabel: deviceLabel(), canal: 'app' });
    setToken(r.token);
    const s = { token: r.token, refreshToken: r.refreshToken, user: r.user };
    await set(K.session, s);
    setSession(s);
  }, []);

  const loginDemo = useCallback(async (rol: 'agente' | 'lider') => {
    const { demoBootstrap } = await import('./demo');
    const b = demoBootstrap(rol);
    const s = { token: 'demo', user: b.user, demo: true };
    setSession(s); setBoot(b);
    await Promise.all([set(K.session, s), set(K.boot, b)]);
  }, []);

  const enqueue = useCallback((tipo: OpTipo, action: OpAction, data: Json, ref?: string) => {
    const op: QueuedOp = { uuid: crypto.randomUUID(), tipo, action, ref, data, at: new Date().toISOString() };
    saveQueue([...queueRef.current, op]).then(() => syncNow());
    return op.uuid;
  }, [saveQueue, syncNow]);

  const pending = useCallback((tipo: OpTipo, action: OpAction = 'create') => queue.filter(o => o.tipo === tipo && o.action === action).reverse(), [queue]);
  const hasPendingUpdate = useCallback((ref: string, action: OpAction) => queue.some(o => o.ref === ref && o.action === action), [queue]);
  const dismissRejected = useCallback(() => { setRejected([]); set(K.rejected, []); }, []);

  const value = useMemo<MobileCtx>(() => ({ session, boot, demo: !!session?.demo, loginDemo, online, syncing, queue, rejected, login, logout, enqueue, pending, hasPendingUpdate, refresh, syncNow, dismissRejected }),
    [session, boot, loginDemo, online, syncing, queue, rejected, login, logout, enqueue, pending, hasPendingUpdate, refresh, syncNow, dismissRejected]);

  if (!ready) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMobile() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useMobile outside MobileProvider');
  return c;
}
