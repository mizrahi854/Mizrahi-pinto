/**
 * Central notification rules. Pure functions – shared by the in-app notification center and by native scheduling.
 * Copy is always neutral: no pressure about low remaining calories, no encouragement to skip meals or "make up" for food.
 */
export type NotifCat =
  | 'day_open' | 'log_food' | 'meal_plan' | 'workout' | 'wake' | 'meal_prep' | 'water' | 'measure'
  | 'day_summary' | 'week_summary' | 'shabbat' | 'restaurant' | 'task_done' | 'achievement' | 'plan' | 'plan_update' | 'custom';

export type NotifMode = 'basic' | 'smart' | 'custom';

export const NOTIF_CATS: { key: NotifCat; label: string; premium: boolean; essential: boolean; defaultTime?: string }[] = [
  { key: 'day_open', label: 'פתיחת היום', premium: true, essential: false, defaultTime: '08:00' },
  { key: 'log_food', label: 'תיעוד תזונה', premium: false, essential: true, defaultTime: '20:00' },
  { key: 'meal_plan', label: 'ארוחה מתוכננת', premium: true, essential: false },
  { key: 'workout', label: 'האימון הבא', premium: true, essential: false },
  { key: 'wake', label: 'קימה בבוקר', premium: true, essential: false, defaultTime: '06:30' },
  { key: 'meal_prep', label: 'הכנת אוכל', premium: true, essential: false },
  { key: 'water', label: 'שתיית מים', premium: true, essential: false },
  { key: 'measure', label: 'עדכון מדדים', premium: true, essential: false },
  { key: 'day_summary', label: 'סיכום היום', premium: false, essential: true, defaultTime: '21:00' },
  { key: 'week_summary', label: 'סיכום השבוע', premium: true, essential: false },
  { key: 'shabbat', label: 'תכנון שישי ושבת', premium: true, essential: false },
  { key: 'restaurant', label: 'יציאה למסעדה', premium: true, essential: false },
  { key: 'task_done', label: 'השלמת משימה', premium: true, essential: false },
  { key: 'achievement', label: 'הישג אישי', premium: true, essential: false },
  { key: 'plan', label: 'התוכנית האישית', premium: true, essential: false },
  { key: 'plan_update', label: 'עדכון התוכנית', premium: true, essential: false },
  { key: 'custom', label: 'תזכורות שיצרתי', premium: true, essential: false },
];

export type NotifPrefs = {
  mode: NotifMode;
  /** per-category switch, used in "custom" mode (missing = on) */
  custom: Partial<Record<NotifCat, boolean>>;
  times: Partial<Record<NotifCat, string>>;
  days: Partial<Record<NotifCat, number[]>>;
  sound: boolean;
  /** hold everything from Friday 16:00 until Saturday night */
  shabbat: boolean;
  /** how long "snooze" hides an item */
  snoozeMin: number;
  /** daily summary may include the numbers (neutral) */
  numericSummary: boolean;
};
export const defaultNotifPrefs: NotifPrefs = { mode: 'smart', custom: {}, times: {}, days: {}, sound: true, shabbat: true, snoozeMin: 60, numericSummary: true };

/** Whether a category may be delivered. Basic plan = essential categories only, whatever the mode says. */
export function catEnabled(prefs: NotifPrefs, cat: NotifCat, premium: boolean): boolean {
  const c = NOTIF_CATS.find((x) => x.key === cat);
  if (!c) return false;
  if (c.premium && !premium) return false;
  if (prefs.mode === 'basic') return c.essential;
  if (prefs.mode === 'custom') return prefs.custom[cat] !== false;
  return true;
}

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
/** Quiet hours may wrap past midnight (22:00 → 07:00). */
export function inQuietHours(nowHHMM: string, start: string, end: string): boolean {
  const n = toMin(nowHHMM), a = toMin(start), b = toMin(end);
  if (a === b) return false;
  return a < b ? n >= a && n < b : n >= a || n < b;
}

/** Shabbat window (approximate, no location data): Friday 16:00 → Saturday 20:00. day 0=Sunday. */
export function inShabbat(day: number, nowHHMM: string): boolean {
  const n = toMin(nowHHMM);
  return (day === 5 && n >= 16 * 60) || (day === 6 && n < 20 * 60);
}

export type DeliveryCtx = { day: number; hhmm: string; quietEnabled: boolean; quietStart: string; quietEnd: string; muted: boolean };
export function canDeliverNow(prefs: NotifPrefs, ctx: DeliveryCtx): boolean {
  if (ctx.muted) return false;
  if (prefs.shabbat && inShabbat(ctx.day, ctx.hhmm)) return false;
  if (ctx.quietEnabled && inQuietHours(ctx.hhmm, ctx.quietStart, ctx.quietEnd)) return false;
  return true;
}

/** One item per event id – never two notifications for the same thing. */
export function dedupe<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
}

/** Neutral summary copy – only states what was logged, never pressures about what remains. */
export function daySummaryText(o: { kcal: number | null; target: number | null; workoutsDone: number; numeric: boolean }): string {
  const parts: string[] = [];
  if (o.numeric && o.kcal != null && o.kcal > 0) parts.push(o.target ? `תועדו ${Math.round(o.kcal).toLocaleString()} מתוך ${o.target.toLocaleString()} קק״ל` : `תועדו ${Math.round(o.kcal).toLocaleString()} קק״ל`);
  if (o.workoutsDone > 0) parts.push('האימון של היום הושלם');
  return parts.length ? parts.join(' · ') : 'אפשר לעבור על היום ולעדכן את היומן.';
}

export const FORBIDDEN_PHRASES = ['נשארו לך רק', 'דלג על', 'פצה', 'שרוף', 'אל תאכל'];
