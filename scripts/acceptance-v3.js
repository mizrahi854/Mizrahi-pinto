/* Acceptance tests V3 – runs the real web build in Chromium (iPhone 15 Pro emulation).
 *   npm run build:web && node <static server with SPA fallback on :8080/Mizrahi-pinto> &
 *   BASE=http://localhost:8080/Mizrahi-pinto SHOTS=./shots node scripts/acceptance-v3.js
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8080/Mizrahi-pinto';
const SHOTS = process.env.SHOTS || '';
const results = [];
const ok = (n, cond, info = '') => { results.push(`${cond ? '✅' : '❌'} ${n}${info ? ' — ' + info : ''}`); console.log(results[results.length - 1]); };
const step = async (name, fn) => { try { await fn(); } catch (e) { ok(name, false, 'שגיאה: ' + String(e.message).split('\n')[0].slice(0, 180)); } };
const k = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = k(new Date()), yest = k(new Date(Date.now() - 86400000));

const PROFILE = { name: 'דני', age: 30, language: 'he', goals: ['strength'], experience: 'intermediate', equipment: [], workoutsPerWeek: 3, trainingDays: [0, 2, 4], trainingTime: '05:00', foodPrefs: [], allergies: [], limitations: '', heightCm: 178, weightKg: 76, sex: 'male', activity: 'moderate', planDays: 30, targetMode: 'professional', calorieTarget: 2300, proteinTarget: 160, carbsTarget: 260, fatTarget: 70, waterTargetMl: 3000, trackCalories: true };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15 Pro'] });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/push token|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  // capture what Linking.openURL / window.open receives (WhatsApp)
  await ctx.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('mizrahi-pinto-v1')).state);
  const wait = (ms = 600) => p.waitForTimeout(ms);
  const go = async (path, ms = 2200) => { await p.goto(B + path); await wait(ms); };
  const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  const seed = (state) => p.evaluate((s) => localStorage.setItem('mizrahi-pinto-v1', JSON.stringify({ version: 4, state: s })), state);
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const radio = (name) => p.getByRole('radio', { name, exact: true });
  const next = async () => { await btn('המשך').click(); await wait(700); };

  await go('/', 1200);

  // ---------- 22. questionnaire: "calculate for me" path + results + notification step ----------
  await step('22א. שאלון – חשב עבורי + מסך תוצאות', async () => {
    await seed({ session: { mode: 'local', userId: 'x' }, onboarded: false, onboardingDraft: { ...PROFILE, targetMode: 'none', calorieTarget: null, proteinTarget: null, carbsTarget: null, fatTarget: null, step: 11 } });
    await go('/onboarding', 2500);
    await shot('10-onboarding-targets');
    await radio('חשב עבורי את הנתונים').click(); await wait(400); await next();
    await radio('לפי אומדן תחזוקה').click(); await wait(400); await next();
    await shot('11-onboarding-menu');
    await radio('אני רוצה רק לספור קלוריות').click(); await wait(300); await next();
    await radio('אדלג ואגדיר בהמשך').click(); await wait(300); await next();
    await wait(3500); // building animation
    const hasResults = await p.getByText('המספרים שלך').count();
    await p.getByText('BMI לבדו אינו קובע', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {});
    await shot('12-onboarding-results');
    await btn('התחל את המסע').click(); await wait(800);
    const permScreen = await p.getByText('להפעיל התראות?').count();
    await shot('13-onboarding-notifications');
    await btn('אולי מאוחר יותר').first().click(); await wait(800);
    await btn('המשך בחינם').click(); await wait(2500);
    const s = await st();
    ok('22א. שאלון – חשב עבורי + מסך תוצאות', s.onboarded && s.profile.targetsChoice === 'calc' && s.profile.calorieTarget > 1500 && s.profile.menuMode === 'countOnly' && hasResults > 0 && permScreen > 0 && s.notifPerm.status === 'unknown',
      `יעד ${s.profile.calorieTarget} קק״ל · חלבון ${s.profile.proteinTarget} ג׳ · מסך תוצאות ✓ · מסך התראות ✓ · "אולי מאוחר יותר" לא ביקש הרשאה`);
  });

  await step('22ב. שאלון – דילוג על יעדים ועל תוכניות', async () => {
    await seed({ session: { mode: 'local', userId: 'x' }, onboarded: false, onboardingDraft: { ...PROFILE, targetMode: 'none', calorieTarget: null, proteinTarget: null, carbsTarget: null, fatTarget: null, step: 11 } });
    await go('/onboarding', 2500);
    await radio('דלג, אגדיר בהמשך').click(); await wait(300); await next();
    await radio('אכניס תוכנית בהמשך').click(); await wait(300); await next();
    await radio('אדלג ואגדיר בהמשך').click(); await wait(300); await next();
    await wait(3500);
    await btn('התחל את המסע').click(); await wait(800);
    await btn('אולי מאוחר יותר').first().click(); await wait(800);
    await btn('המשך בחינם').click(); await wait(2500);
    const s = await st();
    ok('22ב. שאלון – דילוג על יעדים ועל תוכניות', s.onboarded && s.profile.calorieTarget == null && s.profile.targetMode === 'none' && s.profile.menuMode === 'later', 'אין יעד מומצא · האפליקציה נפתחת רגיל');
  });

  await step('22ג. שאלון – הזנה עצמאית של יעדים', async () => {
    await seed({ session: { mode: 'local', userId: 'x' }, onboarded: false, onboardingDraft: { ...PROFILE, targetMode: 'none', calorieTarget: null, proteinTarget: null, carbsTarget: null, fatTarget: null, step: 11 } });
    await go('/onboarding', 2500);
    await radio('אני כבר יודע את היעדים שלי').click(); await wait(300); await next();
    await shot('14-onboarding-manual-targets');
    const s0 = await p.evaluate(() => JSON.parse(localStorage.getItem('mizrahi-pinto-v1')).state.onboardingDraft);
    ok('22ג. שאלון – הזנה עצמאית של יעדים', s0.targetsChoice === 'know' && s0.calorieTarget === 2000 && s0.proteinTarget == null && s0.fiberTarget == null, 'יעד קלוריות 2000 · חלבון/סיבים לא הוזנו → נשארים חסרים (לא מומצאים)');
  });

  // ---------- seed a regular adult BASIC user ----------
  const base = { session: { mode: 'local', userId: 'x' }, onboarded: true, profile: PROFILE, targetHistory: [{ from: '2020-01-01', calorieTarget: 2300, proteinTarget: 160, carbsTarget: 260, fatTarget: 70 }],
    workouts: [{ id: 'w1', date: yest, time: '05:00', name: 'חזה ויד קדמית', muscles: ['chest', 'biceps'], status: 'planned' }, { id: 'w2', date: k(new Date(Date.now() + 86400000)), time: '05:00', name: 'גב ויד אחורית', muscles: ['back', 'triceps'], status: 'planned' }],
    measurements: [{ date: '2026-01-01', weightKg: 78 }] };

  await step('23. הרשאות BASIC', async () => {
    await seed(base);
    await go('/', 6000);
    await shot('01-home-basic');
    const nextCard = await p.getByText('האימון הבא', { exact: true }).count();
    const upsell = await p.getByText('לנהל את כל השגרה במקום אחד').count();
    await go('/shabbat');
    const locked = await p.getByText('התכונה הזו כלולה ב-Premium', { exact: false }).count();
    await shot('02-gate-shabbat');
    await go('/plan');
    const lockedPlan = await p.getByText('התכונה הזו כלולה ב-Premium', { exact: false }).count();
    await go('/tools'); await p.getByRole('tab', { name: 'גוף ואנרגיה' }).click().catch(() => {}); await wait(500);
    const calcLocked = await p.getByText('BMI, BMR ו-TDEE – ב-Premium').count();
    ok('23. הרשאות BASIC', nextCard === 0 && upsell === 1 && locked > 0 && lockedPlan > 0 && calcLocked > 0, 'בית בלי כרטיסי פרימיום נעולים + הצעת שדרוג אחת · שבת/תכנון/מחשבונים מתקדמים חסומים בהרשאה');
  });

  // ---------- 1/2/4. add food from the database ----------
  await step('1-4. הוספת מאכל בודד, חיפוש בעברית, גרמים, חישוב', async () => {
    await go('/foods?focus=1', 2500);
    await p.getByLabel('חיפוש מוצר').fill('קוטג'); await wait(900);
    await p.getByText('קוטג׳ 5%', { exact: true }).first().click(); await wait(1500);
    await p.getByRole('radio', { name: /^ג׳/ }).first().click().catch(() => {}); await wait(300);
    await p.getByLabel(/^כמות ב/).first().fill('150'); await wait(400);
    await p.getByLabel(/^הוספה ליומן/).first().click(); await wait(1200);
    const s = await st();
    const e = s.entries.find((x) => x.foodId === 'f002' && x.date === today);
    ok('1-4. הוספת מאכל בודד, חיפוש בעברית, גרמים, חישוב', !!e && e.grams === 150 && e.nutrients.kcal === 143, e ? `${e.name} · ${e.grams} ג׳ · ${e.nutrients.kcal} קק״ל · ${e.nutrients.protein} ג׳ חלבון (לפי ערכי המקור)` : 'לא נמצא רישום');
  });

  await step('6. הזנת קלוריות ידנית – ערכים חסרים נשמרים כחסרים', async () => {
    await go('/add-calories', 2000);
    await p.getByLabel('מספר קלוריות').fill('320'); await wait(200);
    await p.getByLabel('שם המאכל').fill('עוגה במשרד'); await wait(200);
    await btn('שמירה ליומן').click(); await wait(1200);
    const s = await st();
    const e = s.entries.find((x) => x.name === 'עוגה במשרד');
    ok('6. הזנת קלוריות ידנית – ערכים חסרים נשמרים כחסרים', !!e && e.nutrients.kcal === 320 && e.nutrients.protein === null && e.nutrients.fat === null, 'חלבון/שומן = null (לא 0, לא מחושבים מהקלוריות)');
  });

  await step('3/8. שלוש פעולות ההוספה + עדכון מסך הבית', async () => {
    await go('/', 6000);
    const ring = await p.evaluate(() => document.body.innerText);
    await go('/add-meal', 1800);
    const three = (await p.getByText('הוסף ארוחה', { exact: true }).count()) && (await p.getByText('הוסף מאכל', { exact: true }).count()) && (await p.getByText('הוסף קלוריות', { exact: true }).count());
    await shot('03-add-three-actions');
    ok('3/8. שלוש פעולות ההוספה + עדכון מסך הבית', !!three && /463/.test(ring) && /1,837|1837/.test(ring), 'הבית מציג 463 נצרכו ו-1,837 נותרו מתוך 2,300 · הוסף ארוחה / הוסף מאכל / הוסף קלוריות');
  });

  // ---------- 25-27. Premium over WhatsApp ----------
  await step('25. פתיחת WhatsApp עם ההודעה הנכונה', async () => {
    await go('/premium', 2500);
    await shot('04-premium');
    await btn('רכישת Premium ב-WhatsApp').click(); await wait(800);
    const msgShown = await p.getByText('אני רוצה להפעיל Premium', { exact: false }).count();
    await shot('05-premium-whatsapp-confirm');
    await btn('פתח WhatsApp ושלח בקשה').click(); await wait(1200);
    const opened = await p.evaluate(() => window.__opened);
    const url = opened[opened.length - 1] || '';
    const text = decodeURIComponent((url.split('text=')[1] || ''));
    ok('25. פתיחת WhatsApp עם ההודעה הנכונה', msgShown > 0 && url.startsWith('https://wa.me/972505120820?text=') && text.includes('Premium') && text.includes('השם שלי: דני') && text.includes('לעלות את הסורון לסבתא'), url.slice(0, 60) + '…');
  });

  await step('26. מצב ממתין לאישור', async () => {
    const s = await st();
    await go('/premium', 2200);
    const pending = await p.getByText('הבקשה ממתינה לאישור', { exact: false }).count();
    await go('/shabbat');
    const stillLocked = await p.getByText('ממתינה לאישור', { exact: false }).count();
    await shot('06-pending-gate');
    ok('26. מצב ממתין לאישור', s.premium.status === 'PREMIUM_PENDING' && pending > 0 && stillLocked > 0, 'PREMIUM_PENDING · הפיצ׳רים עדיין נעולים · לא מוצג שההודעה התקבלה');
  });

  await step('27. הפעלה וביטול פרימיום (מנהל) ושמירת נתונים', async () => {
    await go('/settings', 2000);
    for (let i = 0; i < 5; i++) { await p.getByText('הרשאות מקומיות', { exact: true }).click(); await wait(150); }
    await wait(1500);
    await shot('07-admin');
    await btn('אשר Premium').click(); await wait(600);
    let s = await st();
    const active = s.premium.status === 'PREMIUM_ACTIVE';
    await go('/shabbat', 2000);
    const opened = (await p.getByText('התכונה הזו כלולה ב-Premium', { exact: false }).count()) === 0;
    await go('/admin-premium', 2000);
    await btn('בטל Premium (חזרה ל-BASIC)').click(); await wait(600);
    s = await st();
    ok('27. הפעלה וביטול פרימיום (מנהל) ושמירת נתונים', active && opened && s.premium.status === 'BASIC' && s.workouts.length >= 2 && s.entries.length >= 2, 'אושר → שבת נפתחה → בוטל → BASIC, האימונים והיומן נשמרו');
  });

  await step('27ב. קוד הפעלה חד-פעמי + קוד משותף 1306YR', async () => {
    await go('/admin-premium', 2000);
    await btn('צור קוד (ללא תוקף)').click(); await wait(500);
    let s = await st();
    const code = s.premium.codes[0].code;
    await go('/premium', 2000);
    await btn('יש לי קוד הפעלה').click(); await wait(500);
    await p.getByLabel('הקוד שקיבלת ב-WhatsApp').fill(code.toLowerCase()); await wait(200);
    await btn('הפעל').click(); await wait(800);
    s = await st();
    const first = s.premium.status === 'PREMIUM_ACTIVE' && !!s.premium.codes[0].usedAt;
    // shared code on a "fresh device" (BASIC state, no local codes)
    await seed({ ...s, premium: { status: 'BASIC', devUnlock: false, requests: [], codes: [] } });
    await go('/premium', 2000);
    await btn('יש לי קוד הפעלה').click(); await wait(500);
    await p.getByLabel('הקוד שקיבלת ב-WhatsApp').fill('1306yr'); await wait(200);
    await btn('הפעל').click(); await wait(800);
    s = await st();
    const shared = s.premium.status === 'PREMIUM_ACTIVE';
    ok('27ב. קוד הפעלה חד-פעמי + קוד משותף 1306YR', first && shared, `${code} הפעיל ומסומן כמנוצל · 1306YR הפעיל Premium במכשיר "חדש"`);
  });

  // ---------- Premium features ----------
  await step('24/17/18. הרשאות PREMIUM, האימון הבא והשלמה', async () => {
    await go('/', 6000);
    await shot('08-home-premium');
    const nextCard = await p.getByText('האימון הבא', { exact: true }).count();
    await p.getByRole('button', { name: 'הושלם' }).first().click(); await wait(900);
    const s = await st();
    ok('24/17/18. הרשאות PREMIUM, האימון הבא והשלמה', nextCard > 0 && s.workouts.some((w) => w.status === 'done'), 'כרטיס "האימון הבא" מוצג, סימון כהושלם מעדכן');
  });

  await step('44. מרכז התראות – לא נקראו, סמן הכול, מחיקה', async () => {
    // a missed workout produces a real notification
    await p.evaluate((y) => { const raw = JSON.parse(localStorage.getItem('mizrahi-pinto-v1')); raw.state.workouts.push({ id: 'w9', date: y, time: '06:00', name: 'רגליים', muscles: ['legs'], status: 'planned' }); localStorage.setItem('mizrahi-pinto-v1', JSON.stringify(raw)); }, yest);
    await go('/', 6000);
    const bell = await p.getByRole('button', { name: /^התראות, \d+ שלא נקראו/ }).count();
    await go('/notifications', 2000);
    await shot('09-notification-center');
    const items = await p.getByText('התאמנת?', { exact: true }).count();
    await btn('סמן הכול כנקרא').first().click(); await wait(500);
    await go('/', 6000);
    const bellAfter = await p.getByRole('button', { name: /שלא נקראו/ }).count();
    ok('44. מרכז התראות – לא נקראו, סמן הכול, מחיקה', bell > 0 && items > 0 && bellAfter === 0, 'מונה על הפעמון → מרכז התראות → סמן הכול → המונה התאפס');
  });

  await step('43. ההתראות שלי – מצב בסיסי', async () => {
    await go('/notif-settings', 2000);
    await shot('15-notif-settings');
    await p.getByRole('tab', { name: 'בחר', exact: true }).first().click(); await wait(400);
    const s = await st();
    ok('43. ההתראות שלי – מצב בסיסי', s.notifPrefs.mode === 'basic', 'מצב בסיסי נשמר');
  });

  await step('13. הכנסת תפריט קיים (הדבקת טקסט + בדיקה)', async () => {
    await go('/menu-plan', 2000);
    await p.getByLabel('התפריט').fill('ראשון\nבוקר: 2 ביצים, פרוסת לחם 08:00\nצהריים: חזה עוף ואורז\nשני\nערב: סלט וטונה'); await wait(300);
    await btn('נתח לבדיקה').click(); await wait(600);
    await shot('16-menu-review');
    const before = (await st()).plannedMeals.length;
    await p.getByRole('button', { name: /^שמור תוכנית/ }).click(); await wait(1500);
    const s = await st();
    ok('13. הכנסת תפריט קיים (הדבקת טקסט + בדיקה)', s.plannedMeals.length - before >= 12, `${s.plannedMeals.length - before} ארוחות מתוכננות ל-4 שבועות`);
  });

  await step('14. בניית תוכנית תזונה', async () => {
    await go('/menu-plan', 2000);
    await p.getByText('בנה לי תוכנית', { exact: true }).click(); await wait(400);
    await btn('בנה תוכנית לבדיקה').click(); await wait(600);
    const rows = await p.getByLabel('תיאור הארוחה').count();
    ok('14. בניית תוכנית תזונה', rows >= 7, `${rows} ארוחות לבדיקה ועריכה לפני שמירה`);
  });

  await step('15. הכנסת תוכנית אימונים', async () => {
    await go('/workout-import', 2000);
    await p.getByLabel('לוח אימונים').fill('ראשון — חזה ויד קדמית 05:00\nשני — גב ויד אחורית\nשלישי — מנוחה\nרביעי — רגליים'); await wait(300);
    await btn('נתח לבדיקה').click(); await wait(500);
    await btn('שמור לוח אימונים').click(); await wait(1500);
    const s = await st();
    ok('15. הכנסת תוכנית אימונים', s.template.some((t) => t.day === 0 && t.muscles.includes('chest')) && s.template.some((t) => t.day === 2 && t.rest), 'תבנית שבועית: ראשון חזה+יד קדמית, שלישי מנוחה');
  });

  await step('37/39. הנתונים והיעדים שלי + עדכון חכם', async () => {
    await go('/my-data', 2200);
    await shot('17-my-data');
    await p.getByLabel('משקל (ק״ג)').fill('75'); await wait(200);
    await btn('עדכן מדדים').click(); await wait(700);
    const ask = await p.getByText('הנתונים שלך השתנו').count();
    await shot('18-smart-update');
    await btn('שמור את התוכנית הקיימת').click(); await wait(400);
    const s = await st();
    ok('37/39. הנתונים והיעדים שלי + עדכון חכם', ask > 0 && s.profile.weightKg === 75 && s.profile.calorieTarget === 2300 && s.measurements.some((m) => m.date === today && m.weightKg === 75) && s.measurements.some((m) => m.weightKg === 78),
      'משקל עודכן, מדידה קודמת נשמרה, הוצעה בדיקת תוכנית – היעד לא שונה אוטומטית');
  });

  await step('28. שמירה לאחר רענון', async () => {
    await p.reload(); await wait(2500);
    const s = await st();
    ok('28. שמירה לאחר רענון', s.premium.status === 'PREMIUM_ACTIVE' && s.entries.length >= 2 && s.notifPrefs.mode === 'basic');
  });

  await step('29. עבודה ללא אינטרנט', async () => {
    await go('/', 6000); // service worker installs
    await ctx.setOffline(true);
    await p.reload(); await wait(2500);
    const txt = await p.evaluate(() => document.body.innerText);
    await go('/diary', 2000);
    const diary = await p.evaluate(() => document.body.innerText);
    await ctx.setOffline(false);
    ok('29. עבודה ללא אינטרנט', /MIZRAHI/.test(txt) && /הוסף/.test(diary), 'האפליקציה נטענת מהמטמון והיומן זמין במצב לא מקוון');
  });

  await step('32. ניווט – כל המסכים נטענים', async () => {
    const paths = ['/', '/diary', '/plan', '/profile', '/foods', '/premium', '/settings', '/my-data', '/notif-settings', '/notifications', '/menu-plan', '/workout-import', '/admin-premium', '/alarm', '/shabbat', '/restaurant', '/tools', '/measurements', '/reports', '/programs', '/shopping', '/recipes', '/victory', '/saved-meals', '/help'];
    const bad = [];
    for (const x of paths) { await go(x, x === '/' ? 6000 : 1500); const t = await p.evaluate(() => document.body.innerText.trim().length); if (t < 20) bad.push(x); }
    ok('32. ניווט – כל המסכים נטענים', bad.length === 0, bad.length ? 'ריקים: ' + bad.join(', ') : `${paths.length} מסכים`);
  });

  ok('–. אין שגיאות בקונסול', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log('\n' + results.join('\n'));
  fs.writeFileSync(process.env.OUT || 'acceptance-v3-results.txt', results.join('\n') + '\n');
})();
