import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { initialState } from './seed';
import { api, ApiError, subscribeStream } from '../shared/api';
import type { SessionUser } from '../shared/api';

/**
 * Global SOC store. Mirrors the prototype's DCLogic `state` / `setState` contract so module code is a 1:1 port:
 * `setState(partial)` or `setState(prev => partial)` shallow-merges into the root state.
 *
 * Two modes:
 *  - Server mode (after logging in against the API): collections are loaded from PostgreSQL, every change an
 *    administrator makes is saved back (per collection, with optimistic versioning), and changes coming from
 *    phones or other SOC sessions arrive live over Server-Sent Events.
 *  - Demo mode (no server reachable): the design's seed data, persisted in localStorage.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppState = Record<string, any>;
export type StateUpdate = Partial<AppState> | ((prev: AppState) => Partial<AppState> | null | undefined);

const STORAGE_KEY = 'app-liderman-soc:v1';
/** UI-only keys: never persisted or sent to the server (superset of the server's TRANSIENT_KEY). */
export const TRANSIENT = /^(show|clock$|qrModal|horarioPendingFile|clienteFilterOpen|zonaFilterOpen|view$|.*Form$|.*Search$|.*Sel$|.*Input$|new[A-Z]|bulkQrSummary|activeClienteId|expandedClienteIds|bibliotecaOpenKey|biblioFiltro|monitorFiltro|monitorTab|dashboardSubview|tracking|selectedPersonId|mapMode|gaugeValue|unidadAgentesView|horarioActiveZona|horarioParseError|catImportError|puntoForms|deptoClienteSel|deptoUnidadSel|serverMode$|gpsLive$|sessionUser$|readOnly$|syncError$|lastCredentials$|liveAlert$)/;

function loadLocal(): AppState {
  const base: AppState = { ...initialState, puntoForms: {} };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) Object.assign(base, JSON.parse(raw));
  } catch { /* storage unavailable or corrupt: fall back to seed */ }
  return base;
}

function persistLocal(state: AppState) {
  try {
    const out: AppState = {};
    for (const [k, v] of Object.entries(state)) if (!TRANSIENT.test(k)) out[k] = v;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch { /* quota or private mode: ignore */ }
}

export function resetDemoData() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
}

interface Ctx {
  state: AppState;
  setState: (u: StateUpdate) => void;
  /** Switch to server mode for this user (token already set in the API client). */
  connect: (user: SessionUser) => Promise<void>;
  disconnect: () => void;
}
const StoreCtx = createContext<Ctx | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setRaw] = useState<AppState>(loadLocal);
  const setState = useCallback((u: StateUpdate) => {
    setRaw(prev => {
      const patch = typeof u === 'function' ? u(prev) : u;
      return patch ? { ...prev, ...patch } : prev;
    });
  }, []);

  const versions = useRef<Record<string, number>>({});
  const synced = useRef<Record<string, unknown>>({}); // last value known to be on the server, per key
  const timers = useRef<Record<string, number>>({});
  const stateRef = useRef(state);
  stateRef.current = state;

  /** Load one key (or all) from the server and mark it as synced. */
  const pull = useCallback(async (key?: string) => {
    if (key) {
      const r = await api<{ value: unknown; version: number }>(`/state/${key}`);
      if (r.value == null) return;
      versions.current[key] = r.version; synced.current[key] = r.value;
      setState({ [key]: r.value });
      return;
    }
    const all = await api<Record<string, { value: unknown; version: number }>>('/state');
    const patch: AppState = {};
    for (const [k, v] of Object.entries(all)) { versions.current[k] = v.version; synced.current[k] = v.value; patch[k] = v.value; }
    setState(patch);
  }, [setState]);

  const pullGps = useCallback(async () => {
    try { setState({ gpsLive: await api('/gps/live') }); } catch { /* ignore */ }
  }, [setState]);

  const connect = useCallback(async (user: SessionUser) => {
    const readOnly = !(user.tipo === 'liderman' && user.perfil === 'Administrador');
    setState({ serverMode: true, sessionUser: user, readOnly, syncError: '' });
    await pull();
    await pullGps();
  }, [pull, pullGps, setState]);

  const disconnect = useCallback(() => {
    versions.current = {}; synced.current = {};
    setRaw({ ...loadLocal(), serverMode: false });
  }, []);

  // Demo mode: persist locally.
  const localTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state.serverMode) return;
    window.clearTimeout(localTimer.current);
    localTimer.current = window.setTimeout(() => persistLocal(state), 300);
  }, [state]);

  // Server mode: push changed collections (administrators only), debounced per key.
  useEffect(() => {
    if (!state.serverMode || state.readOnly) return;
    for (const [key, value] of Object.entries(state)) {
      if (TRANSIENT.test(key) || !(key in synced.current) && !(key in initialState)) continue;
      if (synced.current[key] === value || value === undefined) continue;
      window.clearTimeout(timers.current[key]);
      timers.current[key] = window.setTimeout(async () => {
        const v = stateRef.current[key];
        if (synced.current[key] === v) return;
        try {
          const r = await api<{ version: number; value?: unknown; credentials?: { username: string; password: string }[] }>(`/state/${key}`, {
            method: 'PUT', body: { value: v, version: key === 'users' ? undefined : versions.current[key] },
          });
          versions.current[key] = r.version;
          if (r.value !== undefined) { synced.current[key] = r.value; setState({ [key]: r.value }); }
          else synced.current[key] = v;
          if (r.credentials?.length) {
            setState({ lastCredentials: r.credentials });
          }
          setState({ syncError: '' });
        } catch (e) {
          if (e instanceof ApiError && e.status === 409) {
            // Someone else (a phone or another SOC) changed it first: take the server copy.
            const cur = (e.body as { current?: { value: unknown; version: number } })?.current;
            if (cur) { versions.current[key] = cur.version; synced.current[key] = cur.value; setState({ [key]: cur.value, syncError: 'Se recibieron cambios recientes; revise y vuelva a aplicar su edición.' }); }
          } else {
            setState({ syncError: 'No se pudo guardar en el servidor. Se reintentará.' });
            synced.current[key] = undefined; // retry on next change
          }
        }
      }, 600);
    }
  }, [state, setState]);

  // Live updates from the server.
  useEffect(() => {
    if (!state.serverMode) return;
    let gpsTimer: number | undefined;
    const unsub = subscribeStream(e => {
      if (e.type === 'state' && e.key && (e.key === 'users' || e.version !== versions.current[e.key])) pull(e.key).catch(() => {});
      if (e.type === 'gps') { window.clearTimeout(gpsTimer); gpsTimer = window.setTimeout(pullGps, 2000); }
      if (e.type === 'alerta') setState({ liveAlert: { tipo: e.tipo, usuario: e.usuario, at: e.at } });
    });
    const poll = window.setInterval(pullGps, 30000);
    return () => { unsub(); window.clearInterval(poll); window.clearTimeout(gpsTimer); };
  }, [state.serverMode, pull, pullGps, setState]);

  const value = useMemo(() => ({ state, setState, connect, disconnect }), [state, setState, connect, disconnect]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error('useApp must be used inside <AppStoreProvider>');
  return ctx;
}

/** Next numeric id for a collection of `{ id: number }` records. */
export function nextId(list: { id?: number }[] | undefined): number {
  return (list || []).reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
}
