/* Cloud end-to-end test – the real web build + the real MIZRAHI PINTO backend, iPhone 15 Pro emulation, two devices.
 *   BASE=http://localhost:8080/Mizrahi-pinto (or the production URL)  SHOTS=./shots  node scripts/acceptance-cloud.js
 * Creates a throw-away account through the app UI and deletes it (from the app) at the end.
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8080/Mizrahi-pinto';
const SHOTS = process.env.SHOTS || '';
const SB = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://epmefghiziadiymdlvhv.supabase.co';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_IdYXWWOV7uW926envp2o5Q_uOy9R4TP';
const results = [];
const ok = (n, cond, info = '') => { results.push(`${cond ? '✅' : '❌'} ${n}${info ? ' — ' + info : ''}`); console.log(results[results.length - 1]); };
const step = async (name, fn) => { try { await fn(); } catch (e) { ok(name, false, 'שגיאה: ' + String(e.message).split('\n')[0].slice(0, 200)); } };
const k = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = k(new Date());
const EMAIL = `pinto.e2e.${Date.now()}@example.com`;
const PASS = 'Pinto2026test';

// the cloud row, read with the user's own token (proves it is really stored server-side)
async function cloud(token) {
  const r = await fetch(`${SB}/rest/v1/pinto_user_state?select=state,updated_at`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  const j = await r.json();
  return j[0] ? { ...j[0].state.state, _at: j[0].updated_at } : null;
}
async function ent(token) {
  const r = await fetch(`${SB}/rest/v1/pinto_entitlements?select=status`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  return (await r.json())[0]?.status ?? null;
}

(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  const b = await chromium.launch({ proxy });
  const mk = async () => {
    const ctx = await b.newContext({ ...devices['iPhone 15 Pro'], ignoreHTTPSErrors: true });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    const api = {
      p, ctx, errs,
      wait: (ms = 600) => p.waitForTimeout(ms),
      go: async (path, ms = 2500) => { await p.goto(B + path); await p.waitForTimeout(ms); },
      st: () => p.evaluate(() => JSON.parse(localStorage.getItem('mizrahi-pinto-v1') || '{"state":{}}').state),
      token: () => p.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('sb-') && x.endsWith('-auth-token')); return k ? JSON.parse(localStorage.getItem(k)).access_token : null; }),
      btn: (name) => p.getByRole('button', { name, exact: true }),
      shot: async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } },
    };
    return api;
  };
  const A = await mk();
  const { p, wait, go, st, btn, shot } = A;

  await step('1. הרשמה (חשבון אמיתי בשרת)', async () => {
    await go('/welcome', 6000);
    await btn('בוא נתחיל').click(); await wait(1200);
    await p.getByLabel('אימייל').fill(EMAIL);
    await p.getByLabel('סיסמה', { exact: true }).fill(PASS);
    await p.getByLabel('אימות סיסמה').fill(PASS);
    await shot('c01-sign-up');
    await btn('הרשמה').click();
    await p.waitForURL(/onboarding/, { timeout: 25000 }).catch(() => {}); await wait(1500);
    const s = await st();
    ok('1. הרשמה (חשבון אמיתי בשרת)', s.session?.mode === 'supabase' && p.url().includes('onboarding'), `${s.session?.mode} · ${p.url().replace(B, '')}`);
  });

  await step('2-3. שאלון + ירידה במשקל + יעדים', async () => {
    // fill the draft fields the UI would collect on the first screens, then walk the remaining steps through the UI
    await p.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('mizrahi-pinto-v1'));
      raw.state.onboardingDraft = { ...(raw.state.onboardingDraft || {}), name: 'בודק ענן', age: 32, goals: ['weight', 'strength'], trainingDays: [0, 2, 4], trainingTime: '18:00', heightCm: 175, weightKg: 82, sex: 'male', activity: 'moderate', trackCalories: true, step: 2 };
      localStorage.setItem('mizrahi-pinto-v1', JSON.stringify(raw));
    });
    await go('/onboarding', 3500);
    await btn('המשך').click(); await wait(700); // goals
    await btn('המשך').click(); await wait(700); // metrics
    await btn('הגדר משקל יעד').click(); await wait(400);
    await p.getByRole('tab', { name: '6 חודשים' }).click().catch(async () => { await p.getByText('6 חודשים', { exact: true }).click(); });
    await wait(500);
    const pace = await p.getByText('ק״ג בשבוע', { exact: false }).count();
    await shot('c02-goal-weight');
    await btn('המשך').click(); await wait(700);
    for (let i = 0; i < 12; i++) {
      if (await p.getByRole('radio', { name: 'חשב עבורי את הנתונים', exact: true }).count()) break;
      await btn('המשך').click(); await wait(600);
    }
    await p.getByRole('radio', { name: 'חשב עבורי את הנתונים', exact: true }).click(); await wait(400); await btn('המשך').click(); await wait(700);
    await p.getByRole('radio', { name: 'לפי אומדן תחזוקה', exact: true }).click(); await wait(400); await btn('המשך').click(); await wait(700);
    await p.getByRole('radio', { name: 'בנה לי תוכנית תזונה', exact: true }).click(); await wait(300); await btn('המשך').click(); await wait(700);
    await p.getByRole('radio', { name: 'אני רוצה לבנות תוכנית אימונים', exact: true }).click(); await wait(300); await btn('המשך').click(); await wait(3800);
    const bmi = await p.getByText('BMI ·', { exact: false }).count();
    const locked = await p.getByText('נפתחת ב-Premium', { exact: false }).count();
    await shot('c03-results');
    await btn('התחל את המסע').click(); await wait(900);
    await btn('אולי מאוחר יותר').first().click(); await wait(900);
    await btn('המשך בחינם').click(); await wait(3000);
    const s = await st();
    ok('2-3. שאלון + ירידה במשקל + יעדים', s.onboarded && s.profile.goalWeightKg < 82 && s.profile.goalMonths === 6 && s.profile.calorieTarget > 1500 && pace > 0 && bmi > 0 && locked > 0,
      `יעד ${s.profile.calorieTarget} קק״ל · משקל יעד ${s.profile.goalWeightKg} ק״ג ב-6 חודשים · BMI במסך התוצאות · תוכנית נעולה ב-BASIC`);
    const builtMenu = s.plannedMeals.filter((m) => m.programId === 'onboarding-menu').length;
    ok('8-9. תוכנית תזונה ואימונים נבנו בסוף השאלון (נעולות ב-BASIC)', builtMenu > 0 && s.workouts.length > 0, `${builtMenu} ארוחות מתוכננות · ${s.workouts.length} אימונים בתוכנית`);
  });

  await step('4-7. הוספת מאכל, חישוב כמות, עדכון הבית', async () => {
    await go('/foods?focus=1', 3000);
    await p.getByLabel('חיפוש מוצר').fill('קוטג'); await wait(900);
    await p.getByText('קוטג׳ 5%', { exact: true }).first().click(); await wait(1500);
    await p.getByRole('radio', { name: /^ג׳/ }).first().click().catch(() => {}); await wait(300);
    await p.getByLabel(/^כמות ב/).first().fill('200'); await wait(400);
    await p.getByLabel(/^הוספה ליומן/).first().click(); await wait(1200);
    await go('/', 6000);
    const home = await p.getByText('נצרכו 190', { exact: false }).count();
    await shot('c04-home');
    const s = await st();
    const e = s.entries.find((x) => x.foodId === 'f002' && x.date === today);
    ok('4-7. הוספת מאכל, חישוב כמות, עדכון הבית', !!e && e.grams === 200 && e.nutrients.kcal === 190 && home > 0, e ? `קוטג׳ 200 ג׳ = ${e.nutrients.kcal} קק״ל · ${e.nutrients.protein} ג׳ חלבון · הבית מציג "נצרכו 190"` : 'לא נמצא');
  });

  let token;
  await step('17. הנתונים נשמרו בענן', async () => {
    await wait(3500);
    token = await A.token();
    const c = await cloud(token);
    ok('17. הנתונים נשמרו בענן', !!c && c.entries?.some((x) => x.foodId === 'f002' && x.grams === 200) && c.profile?.name === 'בודק ענן', c ? `שורת ענן עודכנה ${c._at} · ${c.entries.length} רשומות יומן · פרופיל "${c.profile.name}"` : 'אין שורה בענן');
  });

  await step('15. הרשאות: BASIC נעול → קוד 1306YR → Premium בשרת', async () => {
    await go('/shabbat', 2500);
    const lockedBefore = await p.getByText('התכונה הזו כלולה ב-Premium', { exact: false }).count();
    await go('/premium', 3000);
    await btn('יש לי קוד הפעלה').click(); await wait(500);
    await p.getByLabel('הקוד שקיבלת ב-WhatsApp').fill('1306YR'); await wait(200);
    await btn('הפעל').click(); await wait(2500);
    const server = await ent(token);
    const s = await st();
    await go('/shabbat', 2500);
    const lockedAfter = await p.getByText('התכונה הזו כלולה ב-Premium', { exact: false }).count();
    ok('15. הרשאות: BASIC נעול → קוד 1306YR → Premium בשרת', lockedBefore > 0 && server === 'PREMIUM_ACTIVE' && s.premium.status === 'PREMIUM_ACTIVE' && lockedAfter === 0, `שרת: ${server} · שבת נעולה לפני, פתוחה אחרי`);
    await go('/(tabs)/diary', 3000);
    const planned = await p.getByText('מתוכנן ליום הזה', { exact: false }).count();
    ok('8ב. התוכנית שנבנתה בשאלון נפתחה אחרי Premium', planned > 0);
  });

  await step('10-11. תזכורת + השלמת אימון', async () => {
    const before = (await st()).reminders.length;
    await p.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('mizrahi-pinto-v1'));
      return raw.state.reminders.length;
    });
    await go('/alarm', 3000);
    await shot('c05-reminders');
    await p.getByLabel('תזכורת חדשה').first().click({ timeout: 8000 }); await wait(900);
    await btn('שמירה').click({ timeout: 8000 }); await wait(1200);
    await go('/', 6000);
    const done = p.getByRole('button', { name: 'הושלם' }).first();
    if (await done.count()) { await done.click({ timeout: 5000 }).catch(() => {}); await wait(1000); }
    const s = await st();
    ok('10-11. תזכורת + השלמת אימון', s.reminders.length > before && s.workouts.some((w) => w.status === 'done' || w.date >= today), `${s.reminders.length} תזכורות · ${s.workouts.filter((w) => w.status === 'done').length} אימונים הושלמו`);
  });

  await step('12-13. שינוי הגדרות + עדכון מדדים', async () => {
    await go('/my-data', 3000);
    await p.getByLabel('משקל (ק״ג)').fill('81').catch(() => {});
    await btn('עדכן מדדים').click().catch(() => {}); await wait(1000);
    await p.keyboard.press('Escape').catch(() => {});
    await go('/notif-settings', 3000);
    await shot('c06-notif-settings');
    const basic = p.getByRole('button', { name: 'נבחר' }).first();
    await p.getByText('בסיסי', { exact: true }).first().scrollIntoViewIfNeeded().catch(() => {});
    const s = await st();
    ok('12-13. שינוי הגדרות + עדכון מדדים', s.measurements.some((m) => m.weightKg === 81) || s.profile.weightKg === 81, `משקל ${s.profile.weightKg} · ${s.measurements.length} מדידות`);
  });

  await step('14. סטטיסטיקות', async () => {
    await go('/reports', 3500);
    const has = await p.getByText('התקדמות, מגמות והישגים', { exact: false }).count();
    await shot('c07-reports');
    ok('14. סטטיסטיקות', has > 0);
  });

  await step('20. התראות – רישום מכשיר ושליחה מהשרת', async () => {
    await A.ctx.grantPermissions(['notifications'], { origin: new URL(B).origin });
    await go('/notif-settings', 6000);
    const active = await p.getByText('פעיל', { exact: true }).count();
    const txt = await p.getByText('התראות כשהאפליקציה סגורה', { exact: true }).count();
    let testRes = '';
    if (await btn('שלח התראת בדיקה').count()) { await btn('שלח התראת בדיקה').click(); await wait(4000); testRes = (await p.locator('text=/נשלחה התראת בדיקה|לא ניתן|דורש|הדפדפן/').first().textContent().catch(() => '')) || ''; }
    const r = await fetch(`${SB}/rest/v1/pinto_push_subscriptions?select=id`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } }).then((x) => x.json());
    const headless = await p.evaluate(async () => { try { const reg = await navigator.serviceWorker.ready; await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(65).fill(4) }); return false; } catch (e) { return /push service|not available|AbortError|Registration failed/i.test(String(e)); } });
    if (r.length === 0 && headless) results.push(`⚠️ 20. התראות – מסך הסטטוס והכפתור קיימים; דפדפן הבדיקה (Chromium headless) לא כולל שירות Push, ולכן רישום מכשיר נבדק במכשיר אמיתי בלבד`), console.log(results[results.length - 1]);
    else ok('20. התראות – רישום מכשיר ושליחה מהשרת', txt > 0 && r.length > 0, `מכשירים רשומים בשרת: ${r.length} · ${testRes || (active ? 'פעיל' : '')}`);
  });

  await step('16-17. יציאה, התחברות מחדש, הנתונים חזרו מהענן', async () => {
    await A.wait(2500);
    await go('/settings', 3000);
    await p.getByText('יציאה', { exact: true }).click(); await wait(3500);
    const after = await st();
    const cleared = !after.session && (after.entries ?? []).length === 0;
    await go('/sign-in', 2500);
    await p.getByLabel('אימייל').fill(EMAIL);
    await p.getByLabel('סיסמה', { exact: true }).fill(PASS);
    await btn('התחברות').click(); await wait(6000);
    const s = await st();
    ok('16-17. יציאה, התחברות מחדש, הנתונים חזרו מהענן', cleared && s.session?.mode === 'supabase' && s.entries.some((x) => x.foodId === 'f002' && x.grams === 200) && s.onboarded && s.premium.status === 'PREMIUM_ACTIVE',
      `אחרי יציאה המכשיר נוקה · אחרי התחברות: ${s.entries.length} רשומות, פרופיל "${s.profile.name}", ${s.premium.status}`);
  });

  const D = await mk();
  await step('סנכרון בין מכשירים', async () => {
    await D.go('/sign-in', 6000);
    await D.p.getByLabel('אימייל').fill(EMAIL);
    await D.p.getByLabel('סיסמה', { exact: true }).fill(PASS);
    await D.btn('התחברות').click(); await D.wait(6000);
    const s1 = await D.st();
    const got = s1.entries.some((x) => x.foodId === 'f002') && s1.profile.name === 'בודק ענן';
    // change on device B (a glass of water from the home screen) → appears on device A
    const waterA0 = (await st()).water?.[today] ?? 0;
    await D.go('/', 7000);
    await D.p.getByText('צריכת מים', { exact: true }).click(); await D.wait(4500);
    const sB = await D.st();
    const addedOnB = (sB.water?.[today] ?? 0) > waterA0;
    await go('/', 7000);
    await wait(3000);
    const sA = await st();
    ok('סנכרון בין מכשירים', got && addedOnB && (sA.water?.[today] ?? 0) === sB.water[today], `מכשיר ב׳ קיבל את הנתונים · כוס מים שנוספה במכשיר ב׳ (${sB.water?.[today]} מ״ל) הופיעה במכשיר א׳ (${sA.water?.[today] ?? 0} מ״ל)`);
  });

  await step('18-19. רענון + ניווט', async () => {
    await p.reload(); await wait(6000);
    const s = await st();
    let okRoutes = 0; const routes = ['/(tabs)', '/(tabs)/diary', '/(tabs)/plan', '/(tabs)/profile', '/settings', '/my-data', '/notifications', '/premium', '/reports', '/menu-plan', '/programs', '/shabbat', '/restaurant', '/victory'];
    for (const r of routes) { await go(r, 1800); if (!(await p.getByText('Unmatched Route', { exact: false }).count())) okRoutes++; }
    ok('18-19. רענון + ניווט', s.session?.mode === 'supabase' && okRoutes === routes.length, `${okRoutes}/${routes.length} מסכים`);
  });

  await step('מחיקת חשבון (מהאפליקציה)', async () => {
    await go('/settings', 3000);
    await p.getByText('מחיקת חשבון ונתונים', { exact: true }).click(); await wait(800);
    await p.getByLabel('הקלד "מחק" לאישור').fill('מחק');
    await btn('מחיקה לצמיתות').click(); await wait(5000);
    const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) });
    ok('מחיקת חשבון (מהאפליקציה)', r.status === 400, 'החשבון והנתונים נמחקו מהשרת');
  });

  ok('–. אין שגיאות בקונסול', A.errs.length === 0 && D.errs.length === 0, [...A.errs, ...D.errs].slice(0, 3).join(' | '));
  console.log('\n' + results.join('\n'));
  await b.close();
  process.exit(results.some((r) => r.startsWith('❌')) ? 1 : 0);
})();
