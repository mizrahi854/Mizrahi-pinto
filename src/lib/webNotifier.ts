import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useApp } from '@/store/useApp';
import { useInbox } from './inbox';
import { canDeliverNow, defaultNotifPrefs } from './notifRules';
import { getPermission, showWebNotification, hrefToPath } from './notifications';

const KEY = 'mp-notified';

/**
 * PWA only: while the app is open, deliver each new in-app notification once as a system notification when the user
 * granted permission – respecting mute, quiet hours and Shabbat mode. One notification per event id.
 */
export function useWebNotifier() {
  const items = useInbox();
  const prefs = useApp((s) => s.notifPrefs ?? defaultNotifPrefs);
  const settings = useApp((s) => s.settings);
  const status = useApp((s) => s.notifPerm?.status);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof localStorage === 'undefined' || status === 'denied') return;
    let cancelled = false;
    (async () => {
      if ((await getPermission()) !== 'granted' || cancelled) return;
      // when the server sends Web Push for this device, it owns system notifications (no duplicates); the center still lists everything
      if (localStorage.getItem('mp-push-on') === '1' && useApp.getState().session?.mode === 'supabase') return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (!canDeliverNow(prefs, { day: now.getDay(), hhmm, quietEnabled: settings.quietEnabled, quietStart: settings.quietStart, quietEnd: settings.quietEnd, muted: settings.muted })) return;
      let shown: string[] = [];
      try { shown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { /* ignore */ }
      const fresh = items.filter((i) => !shown.includes(i.id) && !useApp.getState().notifState?.read?.[i.id]).slice(0, 2);
      for (const i of fresh) await showWebNotification(i.title, i.sub, hrefToPath(i.href));
      if (fresh.length) localStorage.setItem(KEY, JSON.stringify([...shown, ...fresh.map((i) => i.id)].slice(-200)));
    })();
    return () => { cancelled = true; };
  }, [items, prefs, settings, status]);
}
