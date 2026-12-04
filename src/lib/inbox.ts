import { useMemo } from 'react';
import { useApp, defaultNotifState } from '@/store/useApp';
import { useDay, useNextWorkout } from '@/store/selectors';
import { addDays, dateKey, weekOf } from './dates';
import { whenLabel } from './workouts';
import { catEnabled, defaultNotifPrefs, daySummaryText, dedupe, type NotifCat } from './notifRules';
import { defaultPremium, hasPremium } from './premium';
import type { IconName } from '@/components/Icon';

export type InboxItem = { id: string; cat: NotifCat; icon: IconName; title: string; sub: string; href: any; priority: number };

const HREF_FOR: Record<string, string> = { workout: '/(tabs)/plan', did_train: '/(tabs)/plan', meal: '/add-meal', breakfast: '/add-meal', lunch: '/add-meal', dinner: '/add-meal', shabbat_prep: '/shabbat', plan_week: '/(tabs)/plan', restaurant: '/restaurant', shopping: '/shopping' };
const CAT_FOR: Record<string, NotifCat> = { workout: 'workout', did_train: 'workout', alarm: 'wake', daily: 'day_open', meal: 'log_food', breakfast: 'meal_plan', lunch: 'meal_plan', dinner: 'meal_plan', meal_prep: 'meal_prep', water: 'water', shopping: 'plan', plan_week: 'plan', shabbat_prep: 'shabbat', restaurant: 'restaurant', custom: 'custom' };

/**
 * In-app notifications generated only from the user's real data (no fake messages), filtered by the user's
 * category choices, mode, snooze and dismissals. Ids are per-event (and per-day) so one event never appears twice.
 * Copy is neutral – never pressure about low remaining calories, never encourage skipping meals.
 */
export function useAllInbox(): InboxItem[] {
  const today = dateKey();
  const day = useDay(today);
  const { next, missed } = useNextWorkout();
  const events = useApp((s) => s.events);
  const shabbat = useApp((s) => s.shabbat);
  const workouts = useApp((s) => s.workouts);
  const challenges = useApp((s) => s.challenges);
  const reminders = useApp((s) => s.reminders);
  const muted = useApp((s) => s.settings.muted);
  const prefs = useApp((s) => s.notifPrefs ?? defaultNotifPrefs);
  const prem = useApp((s) => s.premium ?? defaultPremium);
  const measurements = useApp((s) => s.measurements);
  const profile = useApp((s) => s.profile);
  const premium = hasPremium(prem);
  return useMemo(() => {
    const now = new Date();
    const h = now.getHours();
    const wd = now.getDay();
    const out: InboxItem[] = [];
    const add = (i: InboxItem) => { if (catEnabled(prefs, i.cat, premium)) out.push(i); };

    if (h >= 5 && h < 12) add({ id: `open-${today}`, cat: 'day_open', icon: 'sun', title: 'בוקר טוב!', sub: 'התוכנית היומית שלך מוכנה.', href: '/(tabs)', priority: 20 });
    for (const w of missed.slice(0, 2)) add({ id: `missed-${w.id}`, cat: 'workout', icon: 'dumbbell', title: 'התאמנת?', sub: `${w.name} – אפשר לסמן כהושלם, לדחות או לבטל`, href: { pathname: '/workout', params: { id: w.id } }, priority: 90 });
    if (next && (next.date === today || next.date === addDays(today, 1))) add({ id: `next-${next.id}`, cat: 'workout', icon: 'bolt', title: 'האימון הבא שלך מתקרב', sub: `${next.name} · ${whenLabel(next)}`, href: { pathname: '/workout', params: { id: next.id } }, priority: 70 });
    const doneToday = workouts.filter((w) => w.date === today && w.status === 'done');
    for (const w of doneToday) add({ id: `done-${w.id}`, cat: 'task_done', icon: 'check', title: 'כל הכבוד על ההתמדה', sub: `${w.name} הושלם`, href: '/(tabs)/plan', priority: 25 });
    for (const e of events.filter((x) => x.type === 'restaurant' && (x.date === today || x.date === addDays(today, 1)))) {
      add({ id: `rest-${e.id}`, cat: 'restaurant', icon: 'food', title: e.date === today ? 'יוצאים למסעדה היום?' : 'מחר יוצאים למסעדה', sub: e.dishIds?.length ? 'המנה כבר נבחרה מראש' : 'אפשר לבחור מנה מראש', href: { pathname: '/restaurant', params: { event: e.id } }, priority: 75 });
    }
    for (const m of day.planned.filter((x) => !x.eatenAt)) add({ id: `meal-${m.id}`, cat: 'meal_plan', icon: 'bowl', title: 'ארוחה מתוכננת', sub: m.title, href: '/(tabs)/plan', priority: 50 });
    if (day.list.length === 0 && h >= 11 && h < 23) add({ id: `log-${today}`, cat: 'log_food', icon: 'bowl', title: 'זמן לעדכן את היומן', sub: 'הארוחות של היום מחכות לך.', href: '/add-meal', priority: 40 });
    if (h >= 20 && h < 24 && (day.list.length > 0 || doneToday.length > 0)) {
      add({ id: `sum-${today}`, cat: 'day_summary', icon: 'chart', title: 'סיכום היום', sub: daySummaryText({ kcal: day.calories ? day.totals.kcal : null, target: day.target.calorieTarget, workoutsDone: doneToday.length, numeric: prefs.numericSummary }), href: '/(tabs)/diary', priority: 35 });
    }
    const ws = weekOf(today)[0]!;
    if (wd === 6 && h >= 17 || wd === 0 && h < 12) add({ id: `week-${ws}`, cat: 'week_summary', icon: 'chart', title: 'השבוע שלך במספרים', sub: 'סיכום הפעילות השבועית שלך מוכן.', href: '/reports', priority: 45 });
    if ((wd === 4 || wd === 5) && !shabbat.appliedWeeks.includes(ws)) add({ id: `shabbat-${ws}`, cat: 'shabbat', icon: 'star', title: 'מתכוננים לסוף השבוע', sub: 'אפשר להכין את תוכנית שישי ושבת.', href: '/shabbat', priority: 60 });
    if (wd === 6 && h >= 17) {
      const nextWs = addDays(ws, 7);
      if (!workouts.some((w) => weekOf(nextWs).includes(w.date))) add({ id: `plan-${nextWs}`, cat: 'plan', icon: 'calendar', title: 'שבוע חדש מתחיל', sub: 'כמה דקות לתכנון אימונים וארוחות', href: '/(tabs)/plan', priority: 55 });
    }
    // weekly workouts all done → a personal achievement (no weight / food involved)
    const weekDays = weekOf(today);
    const wk = workouts.filter((w) => weekDays.includes(w.date) && !w.rest);
    if (wk.length >= 2 && wk.every((w) => w.status === 'done')) add({ id: `ach-${ws}`, cat: 'achievement', icon: 'trophy', title: 'הישג אישי', sub: 'השלמת את האימונים שתכננת השבוע.', href: '/(tabs)/plan', priority: 30 });
    // measurement reminder: adults, at most monthly
    const lastM = measurements[measurements.length - 1]?.date;
    if (profile.age != null && profile.age >= 18 && lastM && lastM <= addDays(today, -30)) add({ id: `measure-${today.slice(0, 7)}`, cat: 'measure', icon: 'weight', title: 'זמן לבדוק את ההתקדמות', sub: 'אפשר לעדכן את הנתונים האישיים שלך.', href: '/my-data', priority: 22 });
    for (const c of challenges.filter((x) => !x.finished && x.startDate <= today && x.endDate >= today)) {
      const done = c.log[today]?.length ?? 0;
      if (done < c.tasks.length) add({ id: `ch-${c.id}-${today}`, cat: 'plan', icon: 'trophy', title: c.name, sub: `${done}/${c.tasks.length} משימות היום`, href: `/victory/${c.id}`, priority: 30 });
    }
    // reminders due in the last 3 hours (in-app delivery; on the web this is the only delivery)
    if (!muted) {
      const nowMin = h * 60 + now.getMinutes();
      for (const r of reminders.filter((x) => x.enabled && x.days.includes(wd) && (!x.startDate || x.startDate <= today) && x.doneOn !== today)) {
        const [rh, rm] = r.time.split(':').map(Number);
        const t = (rh ?? 0) * 60 + (rm ?? 0);
        if (t <= nowMin && nowMin - t <= 180) add({ id: `rem-${r.id}-${today}`, cat: CAT_FOR[r.type] ?? 'custom', icon: 'bell', title: r.title, sub: `תזכורת ל-${r.time}`, href: HREF_FOR[r.type] ?? '/alarm', priority: 65 });
      }
    }
    return dedupe(out).sort((a, b) => b.priority - a.priority);
  }, [today, day, next, missed, events, shabbat.appliedWeeks, workouts, challenges, reminders, muted, prefs, premium, measurements, profile.age]);
}

/** Items not dismissed or snoozed – what the notification center lists. */
export function useInbox(): InboxItem[] {
  const all = useAllInbox();
  const st = useApp((s) => s.notifState ?? defaultNotifState);
  return useMemo(() => { const now = Date.now(); return all.filter((i) => !st.dismissed[i.id] && !(st.snoozed[i.id] && st.snoozed[i.id]! > now)); }, [all, st]);
}

/** Items the user has not opened yet (bell badge). */
export function useUnreadCount(): number {
  const items = useInbox();
  const st = useApp((s) => s.notifState ?? defaultNotifState);
  return useMemo(() => items.filter((i) => !st.read[i.id]).length, [items, st]);
}
