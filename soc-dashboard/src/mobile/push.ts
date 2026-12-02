/**
 * Web Push subscription for avisos (Feed de Impacto) and pánico/emergencia alerts.
 * Works on Android Chrome (browser or installed app) and iOS/iPadOS 16.4+ only when installed to the home
 * screen. Safe no-op elsewhere (e.g. inside the APK's WebView, which has no PushManager).
 */
import { api } from '../shared/api';

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !('Capacitor' in window);

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
};

/**
 * Ask permission (must be called from a user gesture on iOS) and register this device for push.
 * Returns 'enabled' | 'denied' | 'unsupported' | 'error'.
 */
export async function enablePush(): Promise<'enabled' | 'denied' | 'unsupported' | 'error'> {
  if (!pushSupported()) return 'unsupported';
  try {
    const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (perm !== 'granted') return 'denied';
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { publicKey } = await api<{ publicKey: string }>('/push/key');
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
    }
    await api('/push/subscribe', { body: { subscription: sub.toJSON() } });
    return 'enabled';
  } catch {
    return 'error';
  }
}

/** Re-send an existing subscription after login (no prompt). */
export async function refreshPushSubscription() {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await api('/push/subscribe', { body: { subscription: sub.toJSON() } });
  } catch { /* ignore */ }
}

/** Remove this device's subscription (call before logout while the token is still valid). */
export async function disablePush() {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await api('/push/subscribe', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  } catch { /* ignore */ }
}
