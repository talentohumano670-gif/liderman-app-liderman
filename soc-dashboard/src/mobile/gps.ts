/**
 * GPS tracking while the app is open: samples are kept in IndexedDB and uploaded in batches,
 * so the daily route is complete even with gaps in coverage.
 * Note: browsers (especially iOS) pause geolocation when the PWA is in the background.
 */
import { get, set } from 'idb-keyval';
import { api } from '../shared/api';

interface Pt { uuid: string; lat: number; lng: number; accuracy?: number; at: string }
const KEY = 'm:gps';
let watchId: number | null = null;
let last: Pt | null = null;
let flushTimer: number | undefined;

const dist = (a: Pt, b: { lat: number; lng: number }) => {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export let lastPosition: { lat: number; lng: number } | null = null;

async function flush() {
  if (!navigator.onLine) return;
  const pts = (await get<Pt[]>(KEY)) || [];
  if (!pts.length) return;
  try {
    await api('/gps', { body: { points: pts.slice(0, 500) } });
    const rest = ((await get<Pt[]>(KEY)) || []).filter(p => !pts.slice(0, 500).some(x => x.uuid === p.uuid));
    await set(KEY, rest);
  } catch { /* retry next tick */ }
}

export function startGps() {
  if (watchId != null || !('geolocation' in navigator)) return;
  let first = true;
  watchId = navigator.geolocation.watchPosition(async pos => {
    const p: Pt = { uuid: crypto.randomUUID(), lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), accuracy: pos.coords.accuracy, at: new Date(pos.timestamp).toISOString() };
    lastPosition = { lat: p.lat, lng: p.lng };
    if (last && dist(last, p) < 15 && Date.parse(p.at) - Date.parse(last.at) < 60000) return;
    last = p;
    await set(KEY, [...((await get<Pt[]>(KEY)) || []), p].slice(-5000));
    // Upload the first fix immediately so the SOC map shows the user right after login.
    if (first) { first = false; flush(); }
  }, () => { /* permission denied or unavailable */ }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  flushTimer = window.setInterval(flush, 20000);
  window.addEventListener('online', flush);
}

export function stopGps() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null; window.clearInterval(flushTimer);
  window.removeEventListener('online', flush);
}

/** One-shot position for records that need coordinates (pánico, rondas). Resolves null after 8s. */
export function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  return new Promise(res => {
    if (!('geolocation' in navigator)) return res(lastPosition);
    navigator.geolocation.getCurrentPosition(p => res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }), () => res(lastPosition), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
  });
}
