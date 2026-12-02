import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { initialState } from './seed';

/**
 * Global application store. Mirrors the prototype's DCLogic `state` / `setState`
 * contract so module code can be ported 1:1: `setState(partial)` or
 * `setState(prev => partial)` shallow-merges into the root state.
 *
 * Demo data is persisted to localStorage (except transient UI keys) so records
 * created during a session survive a reload.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppState = Record<string, any>;
export type StateUpdate = Partial<AppState> | ((prev: AppState) => Partial<AppState> | null | undefined);

const STORAGE_KEY = 'app-liderman-soc:v1';
const TRANSIENT = /^(show|clock$|qrModal|horarioPendingFile|clienteFilterOpen|zonaFilterOpen|view$)/;

function loadState(): AppState {
  const base: AppState = { ...initialState, puntoForms: {} };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) Object.assign(base, JSON.parse(raw));
  } catch { /* storage unavailable or corrupt: fall back to seed */ }
  return base;
}

function persist(state: AppState) {
  try {
    const out: AppState = {};
    for (const [k, v] of Object.entries(state)) if (!TRANSIENT.test(k)) out[k] = v;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch { /* quota or private mode: ignore */ }
}

export function resetDemoData() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
}

interface Ctx { state: AppState; setState: (u: StateUpdate) => void }
const StoreCtx = createContext<Ctx | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setRaw] = useState<AppState>(loadState);
  const setState = useCallback((u: StateUpdate) => {
    setRaw(prev => {
      const patch = typeof u === 'function' ? u(prev) : u;
      return patch ? { ...prev, ...patch } : prev;
    });
  }, []);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => persist(state), 300);
  }, [state]);
  const value = useMemo(() => ({ state, setState }), [state, setState]);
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
