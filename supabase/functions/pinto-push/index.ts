// MIZRAHI PINTO – server-side notifications (Web Push).
// Runs every 5 minutes from pg_cron (header x-cron-secret) and sends reminders that are due, based on each user's
// real synced data (reminders, planned workouts/meals, diary, notification preferences, quiet hours, Shabbat mode).
// VAPID keys are generated here once and kept in pinto_private.config – never in the app or the repository.
// Actions (POST JSON): { action: 'init' } → public key · { action: 'test' } (user JWT) → test push to the caller ·
// { action: 'cron' } (x-cron-secret) → scheduled run.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const cfg = async (k: string) => (await admin.rpc('pinto_srv_config', { k })).data as string | null;
async function vapid() {
  let pub = await cfg('vapid_public'), priv = await cfg('vapid_private');
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    await admin.rpc('pinto_srv_set_config', { k: 'vapid_private', v: k.privateKey });
    await admin.rpc('pinto_srv_set_config', { k: 'vapid_public', v: k.publicKey });
    pub = k.publicKey; priv = k.privateKey;
  }
  webpush.setVapidDetails('https://mizrahi854.github.io/Mizrahi-pinto/', pub, priv);
  return pub;
}

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; tz: string; fail_count: number };
type Msg = { key: string; title: string; body: string; url: string };

const lastCodes: (number | string)[] = [];
async function sendTo(sub: Sub, m: Omit<Msg, 'key'>) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(m), { TTL: 3600, urgency: 'normal' });
    await admin.from('pinto_push_subscriptions').update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq('id', sub.id);
    lastCodes.push(201);
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    lastCodes.push(code ?? String((e as Error).message ?? e).slice(0, 80));
    if (code === 404 || code === 410) await admin.from('pinto_push_subscriptions').delete().eq('id', sub.id);
    else await admin.from('pinto_push_subscriptions').update({ fail_count: sub.fail_count + 1 }).eq('id', sub.id);
    return false;
  }
}

// ---------- rules (mirror src/lib/notifRules.ts) ----------
const PREMIUM_CATS = new Set(['day_open', 'meal_plan', 'workout', 'wake', 'meal_prep', 'water', 'measure', 'week_summary', 'shabbat', 'restaurant', 'task_done', 'achievement', 'plan', 'plan_update', 'custom']);
const ESSENTIAL = new Set(['log_food', 'day_summary']);
function catEnabled(prefs: any, cat: string, premium: boolean) {
  if (PREMIUM_CATS.has(cat) && !premium) return false;
  const mode = prefs?.mode ?? 'smart';
  if (mode === 'basic') return ESSENTIAL.has(cat);
  if (mode === 'custom') return prefs?.custom?.[cat] !== false;
  return true;
}
const toMin = (t: string) => { const [h, m] = String(t).split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const inQuiet = (n: number, a: string, b: string) => { const x = toMin(a), y = toMin(b); return x === y ? false : x < y ? n >= x && n < y : n >= x || n < y; };
const inShabbat = (day: number, n: number) => (day === 5 && n >= 16 * 60) || (day === 6 && n < 20 * 60);

const BODY: Record<string, string> = {
  alarm: 'בוקר טוב! הגיע הזמן לקום.', workout: 'האימון הבא שלך מתקרב. אפשר גם לדחות או לשנות מועד.', did_train: 'התאמנת היום? אפשר לסמן ✓ בכרטיס האימון.',
  daily: 'רגע לעצמך: תיעוד קצר של היום.', plan_week: 'שבוע חדש מתחיל – כמה דקות לתכנון אימונים וארוחות?', shabbat_prep: 'הזמן להכין את תוכנית שישי-שבת ורשימת הקניות.',
  restaurant: 'יציאה למסעדה מתקרבת – אפשר לבחור מנה מראש.', meal: 'תזכורת עדינה לתעד את הארוחה.', water: 'כוס מים?', sleep: 'הזמן להתחיל להירגע לקראת שינה.',
  recovery: 'זמן קצר למתיחות והתאוששות.', breakfast: 'זמן לארוחת בוקר.', lunch: 'זמן לארוחת צהריים.', dinner: 'זמן לארוחת ערב.',
  meal_prep: 'זמן להכין אוכל מראש לימים הקרובים.', shopping: 'כדאי לעבור על רשימת הקניות.', custom: 'תזכורת אישית שיצרת.',
};
const CAT: Record<string, string> = {
  alarm: 'wake', workout: 'workout', did_train: 'workout', daily: 'log_food', meal: 'log_food', plan_week: 'plan', shabbat_prep: 'shabbat', restaurant: 'restaurant',
  water: 'water', meal_prep: 'meal_prep', breakfast: 'meal_plan', lunch: 'meal_plan', dinner: 'meal_plan', sleep: 'custom', recovery: 'custom', shopping: 'custom', custom: 'custom',
};
const URL_OF: Record<string, string> = { workout: '/(tabs)/plan', did_train: '/(tabs)/plan', plan_week: '/(tabs)/plan', shabbat_prep: '/shabbat', restaurant: '/restaurant', daily: '/(tabs)/diary', meal: '/(tabs)/diary', breakfast: '/(tabs)/diary', lunch: '/(tabs)/diary', dinner: '/(tabs)/diary' };

function localNow(tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  const hour = p.hour === '24' ? '00' : p.hour;
  return { date: `${p.year}-${p.month}-${p.day}`, day, min: Number(hour) * 60 + Number(p.minute) };
}

const WINDOW = 6; // minutes – the cron runs every 5
const due = (at: number, now: number) => now >= at && now - at < WINDOW;

/** Everything due for one user right now (already filtered by preferences, plan, age). */
export function dueMessages(state: any, premium: boolean, now: { date: string; day: number; min: number }): Msg[] {
  const out: Msg[] = [];
  const prefs = state?.notifPrefs ?? { mode: 'smart' };
  const profile = state?.profile ?? {};
  const adult = typeof profile.age === 'number' && profile.age >= 18;
  for (const r of state?.reminders ?? []) {
    if (!r?.enabled || typeof r.time !== 'string' || !Array.isArray(r.days) || !r.days.includes(now.day)) continue;
    if (r.startDate && r.startDate > now.date) continue;
    if (r.doneOn === now.date) continue;
    if (r.snoozedUntil && r.snoozedUntil > Date.now()) continue;
    const cat = CAT[r.type] ?? 'custom';
    if (!catEnabled(prefs, cat, premium)) continue;
    if (!due(toMin(r.time), now.min)) continue;
    out.push({ key: `r:${r.id}:${now.date}`, title: String(r.title || 'תזכורת').slice(0, 80), body: BODY[r.type] ?? BODY.custom, url: URL_OF[r.type] ?? '/' });
  }
  // next workout: 60 min before, unless the user already has a workout reminder
  const hasWorkoutReminder = (state?.reminders ?? []).some((r: any) => r?.enabled && r.type === 'workout');
  if (!hasWorkoutReminder && catEnabled(prefs, 'workout', premium)) {
    for (const w of state?.workouts ?? []) {
      if (w?.date !== now.date || w.rest || w.status !== 'planned' || typeof w.time !== 'string') continue;
      if (due(toMin(w.time) - 60, now.min)) out.push({ key: `w:${w.id}`, title: 'האימון הבא שלך מתקרב', body: `${w.name || 'אימון'} בשעה ${w.time}. אפשר לדחות או לשנות מועד.`, url: '/(tabs)/plan' });
    }
  }
  // planned meals with a time ("שעה HH:MM")
  if (catEnabled(prefs, 'meal_plan', premium)) {
    for (const m of state?.plannedMeals ?? []) {
      if (m?.date !== now.date || m.eatenAt) continue;
      const t = /(\d{1,2}:\d{2})/.exec(String(m.note ?? ''))?.[1];
      if (t && due(toMin(t), now.min)) out.push({ key: `m:${m.id}`, title: 'ארוחה מתוכננת', body: String(m.title || 'הארוחה המתוכננת שלך').slice(0, 120), url: '/(tabs)/diary' });
    }
  }
  // daily summary (neutral copy; numbers only for adults who count calories)
  if (catEnabled(prefs, 'day_summary', premium) && due(toMin(prefs?.times?.day_summary ?? '21:00'), now.min)) {
    const kcal = (state?.entries ?? []).filter((e: any) => e?.date === now.date).reduce((a: number, e: any) => a + (typeof e?.nutrients?.kcal === 'number' ? e.nutrients.kcal : 0), 0);
    const done = (state?.workouts ?? []).filter((w: any) => w?.date === now.date && w.status === 'done' && !w.rest).length;
    const numeric = adult && profile.trackCalories !== false && prefs?.numericSummary !== false;
    const target = numeric ? profile.calorieTarget ?? null : null;
    const parts: string[] = [];
    if (numeric && kcal > 0) parts.push(target ? `תועדו ${Math.round(kcal).toLocaleString('he-IL')} מתוך ${Number(target).toLocaleString('he-IL')} קק״ל` : `תועדו ${Math.round(kcal).toLocaleString('he-IL')} קק״ל`);
    if (done > 0) parts.push('האימון של היום הושלם');
    out.push({ key: `ds:${now.date}`, title: 'סיכום היום', body: parts.length ? parts.join(' · ') : 'אפשר לעבור על היום ולעדכן את היומן.', url: '/(tabs)/diary' });
  }
  // weekly summary – Saturday night
  if (now.day === 6 && catEnabled(prefs, 'week_summary', premium) && due(toMin(prefs?.times?.week_summary ?? '20:30'), now.min)) {
    const from = new Date(now.date + 'T00:00:00Z'); from.setUTCDate(from.getUTCDate() - 6);
    const fromKey = from.toISOString().slice(0, 10);
    const ws = (state?.workouts ?? []).filter((w: any) => w?.date >= fromKey && w?.date <= now.date && !w.rest);
    const done = ws.filter((w: any) => w.status === 'done').length;
    const days = new Set((state?.entries ?? []).filter((e: any) => e?.date >= fromKey && e?.date <= now.date).map((e: any) => e.date)).size;
    out.push({ key: `wk:${now.date}`, title: 'השבוע שלך במספרים', body: `${done}/${ws.length} אימונים · ${days} ימים עם תיעוד`, url: '/reports' });
  }
  return out;
}

async function runCron() {
  await vapid();
  const { data: subs } = await admin.from('pinto_push_subscriptions').select('id,user_id,endpoint,p256dh,auth,tz,fail_count').lt('fail_count', 10).limit(5000);
  const byUser = new Map<string, Sub[]>();
  for (const s of (subs ?? []) as Sub[]) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
  let sent = 0;
  for (const [uid, list] of byUser) {
    const [{ data: st }, { data: ent }] = await Promise.all([
      admin.from('pinto_user_state').select('state').eq('user_id', uid).maybeSingle(),
      admin.from('pinto_entitlements').select('status,expires_at').eq('user_id', uid).maybeSingle(),
    ]);
    if (!st?.state) continue;
    const state = (st.state as any).state ?? st.state;
    const premium = ent?.status === 'PREMIUM_ACTIVE' && (!ent.expires_at || new Date(ent.expires_at) > new Date());
    const now = localNow(list[0]!.tz || 'Asia/Jerusalem');
    const settings = state?.settings ?? {};
    const prefs = state?.notifPrefs ?? {};
    if (settings.muted) continue;
    if (prefs.shabbat !== false && inShabbat(now.day, now.min)) continue;
    if (settings.quietEnabled !== false && inQuiet(now.min, settings.quietStart ?? '22:00', settings.quietEnd ?? '07:00')) continue;
    const msgs = dueMessages(state, premium, now);
    if (!msgs.length) continue;
    const { count } = await admin.from('pinto_push_log').select('key', { count: 'exact', head: true }).eq('user_id', uid).gte('sent_at', new Date(Date.now() - 24 * 3600e3).toISOString());
    let budget = Math.max(0, (settings.maxPerDay ?? 6) - (count ?? 0));
    for (const m of msgs) {
      if (budget <= 0) break;
      // dedupe: the log row is the lock – a message is sent at most once
      const { error } = await admin.from('pinto_push_log').insert({ user_id: uid, key: m.key, title: m.title, body: m.body, url: m.url });
      if (error) continue;
      for (const s of list) if (await sendTo(s, m)) sent++;
      budget--;
    }
  }
  return { users: byUser.size, sent };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  const action = String(body?.action ?? '');
  if (action === 'init') return json({ publicKey: await vapid() });
  if (action === 'cron') {
    const secret = await cfg('cron_secret');
    if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'unauthorized' }, 401);
    return json(await runCron());
  }
  if (action === 'test') {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: 'unauthorized' }, 401);
    await vapid();
    const { data: subs } = await admin.from('pinto_push_subscriptions').select('id,user_id,endpoint,p256dh,auth,tz,fail_count').eq('user_id', user.id);
    if (!subs?.length) return json({ ok: false, error: 'no_subscription' });
    let n = 0;
    lastCodes.length = 0;
    for (const s of subs as Sub[]) if (await sendTo(s, { title: 'ההתראות פועלות ✓', body: 'כך ייראו התזכורות שלך מ-MIZRAHI PINTO.', url: '/notifications' })) n++;
    await admin.from('pinto_push_log').upsert({ user_id: user.id, key: `test:${Date.now()}`, title: 'ההתראות פועלות ✓', body: 'בדיקת התראה', url: '/notifications' });
    return json({ ok: n > 0, sent: n, devices: subs.length, pushService: [...lastCodes] });
  }
  return json({ error: 'unknown_action' }, 400);
});
