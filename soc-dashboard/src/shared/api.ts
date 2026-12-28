/** Minimal API client shared by the SOC and the mobile app (same-origin `/api`). */
export class ApiError extends Error {
  status: number;
  body?: unknown;
  constructor(status: number, message: string, body?: unknown) { super(message); this.status = status; this.body = body; }
}

let token: string | null = null;

/**
 * Server base URL. Empty = same origin (web/PWA served by the API server). The Android APK stores the
 * configured server URL (e.g. https://soc.liderman.com.ec) in localStorage under `apiBase`.
 */
/** Server baked into the build (production APK / web): VITE_API_BASE in soc-dashboard/.env.production. */
export const BUILT_IN_API_BASE = String(import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');
export const getApiBase = () => {
  try { return (localStorage.getItem('apiBase') || BUILT_IN_API_BASE).replace(/\/+$/, ''); } catch { return BUILT_IN_API_BASE; }
};
/** True when this copy of the app is tied to a real server (never fall back to demo accounts). */
export const hasConfiguredServer = () => !!getApiBase();
export const setApiBase = (url: string) => { try { localStorage.setItem('apiBase', url.trim().replace(/\/+$/, '')); } catch { /* ignore */ } };
let onUnauthorized: (() => void) | null = null;

export const setToken = (t: string | null) => { token = t; };
export const getToken = () => token;
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn; };

/**
 * Refresh-token handling: access tokens last 15 minutes. On a 401 the client asks the registered
 * refresher for a new pair once (rotating refresh token) and retries the request.
 */
type Refresher = () => Promise<boolean>;
let refresher: Refresher | null = null;
let refreshing: Promise<boolean> | null = null;
export const setRefreshHandler = (fn: Refresher | null) => { refresher = fn; };
const refreshOnce = () => (refreshing ||= (refresher ? refresher() : Promise.resolve(false)).finally(() => { refreshing = null; }));

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}, retried = false): Promise<T> {
  const res = await fetch(`${getApiBase()}/api${path}`, {
    method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
    headers: { ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
  });
  const text = await res.text();
  let data: { error?: string } | null = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
      if (!retried && refresher && await refreshOnce()) return api<T>(path, opts, true);
      onUnauthorized?.();
    }
    throw new ApiError(res.status, (data && data.error) || `Error ${res.status}`, data);
  }
  return data as T;
}

export interface SessionUser {
  id: number; username: string; nombres: string; tipo: 'liderman' | 'cliente'; perfil: string;
  cedula?: string; correo?: string; telefono?: string; foto?: string; permisos: string[]; activo: boolean;
  fechaCreacion?: string; tipoSangre?: string; fechaNacimiento?: string;
}

export interface Tokens { token: string; refreshToken: string; user: SessionUser }
export const login = (username: string, password: string, device?: { deviceId?: string; deviceLabel?: string; canal?: 'web' | 'app'; otp?: string }) =>
  api<Tokens>('/auth/login', { body: { username, password, ...device } });
export const refreshTokens = (refreshToken: string) => api<Tokens>('/auth/refresh', { body: { refreshToken } });

/** Subscribe to the server's live event stream. Returns an unsubscribe function. Reconnects automatically. */
export function subscribeStream(onEvent: (e: { type: string; key?: string; [k: string]: unknown }) => void) {
  let es: EventSource | null = null;
  let closed = false;
  let retry: number | undefined;
  const open = () => {
    if (closed || !token) return;
    es = new EventSource(`${getApiBase()}/api/stream?token=${encodeURIComponent(token)}`);
    es.onmessage = m => { try { onEvent(JSON.parse(m.data)); } catch { /* ignore malformed */ } };
    // On error (e.g. expired access token) renew the token before reconnecting.
    es.onerror = () => { es?.close(); retry = window.setTimeout(() => { refreshOnce().finally(open); }, 5000); };
  };
  open();
  return () => { closed = true; es?.close(); window.clearTimeout(retry); };
}
