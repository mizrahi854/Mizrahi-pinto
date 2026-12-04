import { useEffect } from 'react';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { useApp } from '@/store/useApp';
import { CLOUD } from '@/config/cloud';

/**
 * Web Push (notifications while the app is closed). The browser creates a subscription with the server's public
 * VAPID key; it is stored in `pinto_push_subscriptions` (RLS: owner only) and the pinto-push server function sends
 * due reminders every 5 minutes. iPhone: works only after "Add to Home Screen" (iOS 16.4+) and permission granted.
 */
const web = () => Platform.OS === 'web' && typeof window !== 'undefined';

export type PushSupport = 'ok' | 'no-sw' | 'no-push' | 'ios-needs-home-screen' | 'not-web';
export function pushSupport(): PushSupport {
  if (!web()) return 'not-web';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua);
  const standalone = (window.matchMedia?.('(display-mode: standalone)').matches ?? false) || (navigator as any).standalone === true;
  if (ios && !standalone) return 'ios-needs-home-screen';
  if (!('serviceWorker' in navigator)) return 'no-sw';
  if (!('PushManager' in window) || !('Notification' in window)) return 'no-push';
  return 'ok';
}

function b64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration() {
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.ready);
  return reg ?? null;
}

/** Subscribe this device and save it on the server. Requires: signed in, permission granted, push supported. */
export async function subscribePush(): Promise<{ ok: boolean; reason?: string }> {
  const sb = supabase;
  const session = useApp.getState().session;
  if (!sb || session?.mode !== 'supabase') return { ok: false, reason: 'signed-out' };
  const sup = pushSupport();
  if (sup !== 'ok') return { ok: false, reason: sup };
  if (Notification.permission !== 'granted') return { ok: false, reason: 'permission' };
  const reg = await registration();
  if (!reg) return { ok: false, reason: 'no-sw' };
  let key = (await sb.rpc('pinto_vapid_public_key')).data as string | null;
  if (!key) {
    const r = await fetch(`${CLOUD.url}/functions/v1/pinto-push`, { method: 'POST', headers: { apikey: CLOUD.publishableKey, 'Content-Type': 'application/json' }, body: '{"action":"init"}' }).then((x) => x.json()).catch(() => null);
    key = r?.publicKey ?? null;
  }
  if (!key) return { ok: false, reason: 'no-key' };
  let sub = await reg.pushManager.getSubscription();
  // a subscription made with another key cannot be used – renew it
  const cur = sub?.options?.applicationServerKey;
  if (sub && cur) {
    const a = new Uint8Array(cur as ArrayBuffer), b = b64ToBytes(key);
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) { await sub.unsubscribe().catch(() => {}); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return { ok: false, reason: 'bad-subscription' };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem';
  const row = { user_id: session.userId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, tz, user_agent: navigator.userAgent.slice(0, 300), fail_count: 0 };
  const { error } = await sb.from('pinto_push_subscriptions').upsert(row, { onConflict: 'endpoint' });
  if (error) {
    // the endpoint may still belong to a previous account on this device: renew the subscription
    await sub.unsubscribe().catch(() => {});
    const fresh = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    const f = fresh.toJSON() as typeof j;
    const again = await sb.from('pinto_push_subscriptions').upsert({ ...row, endpoint: f.endpoint!, p256dh: f.keys!.p256dh!, auth: f.keys!.auth! }, { onConflict: 'endpoint' });
    if (again.error) return { ok: false, reason: again.error.message };
  }
  try { localStorage.setItem('mp-push-on', '1'); } catch { /* ignore */ }
  return { ok: true };
}

/** Remove this device's subscription (sign-out / account deletion / user turned notifications off). */
export async function unsubscribePush() {
  if (!web() || !('serviceWorker' in navigator)) return;
  try { localStorage.removeItem('mp-push-on'); } catch { /* ignore */ }
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  if (supabase && useApp.getState().session?.mode === 'supabase') await supabase.from('pinto_push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe().catch(() => {});
}

/** Ask the server to send a real push to this account's devices right now. */
export async function sendTestPush(): Promise<{ ok: boolean; reason?: string; devices?: number }> {
  if (!supabase || useApp.getState().session?.mode !== 'supabase') return { ok: false, reason: 'signed-out' };
  const s = await subscribePush();
  if (!s.ok) return { ok: false, reason: s.reason };
  const { data, error } = await supabase.functions.invoke('pinto-push', { body: { action: 'test' } });
  if (error) return { ok: false, reason: error.message };
  return { ok: !!data?.ok, reason: data?.error, devices: data?.devices };
}

/** Keeps this device subscribed while signed in with notification permission (no prompt is ever shown from here). */
export function usePushSubscription() {
  const mode = useApp((s) => s.session?.mode);
  const perm = useApp((s) => s.notifPerm?.status);
  useEffect(() => {
    if (mode !== 'supabase' || !web() || pushSupport() !== 'ok') return;
    if (Notification.permission !== 'granted') return;
    subscribePush().catch(() => {});
  }, [mode, perm]);
}

export function pushReasonText(r?: string) {
  switch (r) {
    case 'signed-out': return 'התראות כשהאפליקציה סגורה דורשות חשבון מחובר.';
    case 'ios-needs-home-screen': return 'באייפון: יש להוסיף את האפליקציה למסך הבית (שיתוף ← הוסף למסך הבית) ולפתוח אותה משם.';
    case 'permission': return 'יש לאשר התראות לאפליקציה.';
    case 'no-sw': case 'no-push': case 'not-web': return 'הדפדפן הזה לא תומך בהתראות Push.';
    case 'no_subscription': return 'המכשיר עדיין לא רשום להתראות.';
    default: return r ? `לא ניתן לשלוח כרגע (${r}).` : 'לא ניתן לשלוח כרגע.';
  }
}
