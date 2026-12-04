import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Reminder } from '@/data/types';

/**
 * Local notifications only. iOS does not let a regular app act as a true system alarm
 * (ringing through Silent/Focus while closed requires the AlarmKit / critical-alert entitlement,
 * which Expo Notifications does not provide). The alarm screen states this limitation.
 */
export const notificationsSupported = Platform.OS === 'ios' || Platform.OS === 'android';

export type PermState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/** Web / PWA: Notifications API. On iOS it only exists for an installed home-screen app (iOS 16.4+). */
const webApi = () => (Platform.OS === 'web' && typeof Notification !== 'undefined' ? Notification : null);
export const webNotificationsAvailable = () => !!webApi();

export async function getPermission(): Promise<PermState> {
  const w = webApi();
  if (w) return w.permission === 'granted' ? 'granted' : w.permission === 'denied' ? 'denied' : 'undetermined';
  if (!notificationsSupported) return 'unsupported';
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function requestPermission(): Promise<PermState> {
  const w = webApi();
  if (w) {
    try { const r = await w.requestPermission(); return r === 'granted' ? 'granted' : r === 'denied' ? 'denied' : 'undetermined'; } catch { return 'unsupported'; }
  }
  if (!notificationsSupported) return 'unsupported';
  try {
    const p = await Notifications.requestPermissionsAsync();
    return p.granted ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export function initNotifications() {
  if (!notificationsSupported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

const BODY: Record<Reminder['type'], string> = {
  alarm: 'בוקר טוב! הגיע הזמן לקום.',
  workout: 'האימון הבא שלך מתקרב. אפשר גם לדחות או לשנות מועד.',
  did_train: 'התאמנת היום? אפשר לסמן ✓ בכרטיס האימון.',
  daily: 'רגע לעצמך: תיעוד קצר של היום.',
  plan_week: 'שבוע חדש מתחיל – כמה דקות לתכנון אימונים וארוחות?',
  shabbat_prep: 'הזמן להכין את תוכנית שישי-שבת ורשימת הקניות.',
  restaurant: 'יציאה למסעדה מתקרבת – אפשר לבחור מנה מראש.',
  meal: 'תזכורת עדינה לתעד את הארוחה.',
  water: 'כוס מים?',
  sleep: 'הזמן להתחיל להירגע לקראת שינה.',
  recovery: 'זמן קצר למתיחות והתאוששות.',
  breakfast: 'זמן לארוחת בוקר.',
  lunch: 'זמן לארוחת צהריים.',
  dinner: 'זמן לארוחת ערב.',
  meal_prep: 'זמן להכין אוכל מראש לימים הקרובים.',
  shopping: 'כדאי לעבור על רשימת הקניות.',
  custom: 'תזכורת אישית שיצרת.',
};

/** (Re)schedule one reminder; returns the scheduled ids. Weekday mapping: 0=Sunday → 1. */
export async function scheduleReminder(r: Reminder, opts: { muted?: boolean; muteShabbat?: boolean } = {}): Promise<string[]> {
  if (!notificationsSupported) return [];
  await cancelReminder(r);
  if (!r.enabled || opts.muted) return [];
  const [h, m] = r.time.split(':').map(Number);
  const ids: string[] = [];
  for (const d of r.days) {
    if (opts.muteShabbat && isShabbatSlot(d, h ?? 0)) continue;
    ids.push(
      await Notifications.scheduleNotificationAsync({
        content: { title: r.title, body: BODY[r.type], sound: r.sound === 'none' ? undefined : 'default', data: { reminderId: r.id } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: d + 1, hour: h ?? 7, minute: m ?? 0 },
      }),
    );
  }
  return ids;
}

export async function cancelReminder(r: Reminder) {
  if (!notificationsSupported) return;
  for (const id of r.notificationIds ?? []) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  }
}

/** Approximate Shabbat window for muting (Friday from 16:00 through Saturday). Exact times vary by city and season. */
export const isShabbatSlot = (weekday: number, hour: number) => weekday === 6 || (weekday === 5 && hour >= 16);

/**
 * Web/PWA only: show a system notification NOW through the service worker (works while the app is open or in the
 * background of an installed PWA). It cannot fire while the app is fully closed – that needs Web Push + a server
 * (see the 'push' handler in sw.js), which is not connected.
 */
export async function showWebNotification(title: string, body: string, url = '/') {
  const w = webApi();
  if (!w || w.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) { await reg.showNotification(title, { body, data: { url }, dir: 'rtl', lang: 'he', icon: undefined } as NotificationOptions); return true; }
    new w(title, { body, dir: 'rtl', lang: 'he' });
    return true;
  } catch { return false; }
}

/** Deep link path for a notification item href (expo-router string or {pathname, params}). */
export function hrefToPath(href: any): string {
  if (typeof href === 'string') return href.replace(/\(tabs\)\/?/, '/').replace(/\/+/g, '/') || '/';
  const q = href?.params ? '?' + Object.entries(href.params).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
  return `${href?.pathname ?? '/'}${q}`;
}
