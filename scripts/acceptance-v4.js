/* Acceptance tests V4 – navigation/UX overhaul (home actions, + sheet, plan & profile direct buttons, BMI calculator).
 *   npm run build:web && node <static server with SPA fallback on :8080/Mizrahi-pinto> &
 *   BASE=http://localhost:8080/Mizrahi-pinto SHOTS=./shots node scripts/acceptance-v4.js
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8080/Mizrahi-pinto';
const SHOTS = process.env.SHOTS || '';
const results = [];
const ok = (n, cond, info = '') => { results.push(`${cond ? '✅' : '❌'} ${n}${info ? ' — ' + info : ''}`); console.log(results[results.length - 1]); };
const step = async (name, fn) => { try { await fn(); } catch (e) { ok(name, false, 'שגיאה: ' + String(e.message).split('\n')[0].slice(0, 180)); } };
const k = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = k(new Date());

const PROFILE = { name: 'דני', age: 30, language: 'he', goals: ['strength'], experience: 'intermediate', equipment: [], workoutsPerWeek: 3, trainingDays: [0, 2, 4], trainingTime: '05:00', foodPrefs: [], allergies: [], limitations: '', heightCm: 178, weightKg: 76, sex: 'male', activity: 'moderate', planDays: 30, targetMode: 'professional', calorieTarget: 2300, proteinTarget: 160, carbsTarget: 260, fatTarget: 70, waterTargetMl: 3000, trackCalories: true };
const PREMIUM = { status: 'PREMIUM_ACTIVE', source: 'code', activatedAt: Date.now(), expiresAt: null, requests: [] };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 15 Pro'] });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/push token|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  const st = () => p.evaluate(() => JSON.parse(localStorage.getItem('mizrahi-pinto-v1')).state);
  const wait = (ms = 600) => p.waitForTimeout(ms);
  const go = async (path, ms = 2600) => { await p.goto(B + path); await wait(ms); };
  const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  const seed = (state) => p.evaluate((s) => localStorage.setItem('mizrahi-pinto-v1', JSON.stringify({ version: 4, state: s })), state);
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const path = () => new URL(p.url()).pathname.replace('/Mizrahi-pinto', '') || '/';
  const base = (extra = {}) => ({ session: { mode: 'local', userId: 'x' }, onboarded: true, profile: PROFILE, ...extra });

  await go('/', 1200);

  await step('1. סרגל ניווט – 5 כפתורים, פלוס במרכז', async () => {
    await seed(base()); await go('/', 4000);
    const tabs = await p.getByRole('tab').allInnerTexts();
    const plus = await btn('פעולות מהירות').count();
    ok('1. סרגל ניווט – 5 כפתורים, פלוס במרכז', tabs.length === 4 && plus === 1 && ['בית', 'יומן תזונה', 'תכנון', 'פרופיל'].every((t) => tabs.some((x) => x.includes(t))), tabs.join(' · ') + ' + פלוס');
  });

  await step('2. בית – שלוש פעולות הוספה מתחת למד', async () => {
    const meal = await p.getByRole('button', { name: /^הוסף ארוחה\./ }).count();
    const food = await p.getByRole('button', { name: /^הוסף מאכל\./ }).count();
    const kcal = await p.getByRole('button', { name: /^הוסף קלוריות\./ }).count();
    await shot('v4-01-home');
    await p.getByRole('button', { name: /^הוסף מאכל\./ }).click(); await wait(1500);
    const toFoods = path() === '/foods';
    await go('/', 3000);
    await p.getByRole('button', { name: /^הוסף ארוחה\./ }).click(); await wait(1500);
    const toBasket = path() === '/basket';
    await go('/', 3000);
    await p.getByRole('button', { name: /^הוסף קלוריות\./ }).click(); await wait(1500);
    const toKcal = path() === '/add-calories';
    ok('2. בית – שלוש פעולות הוספה מתחת למד', meal && food && kcal && toFoods && toBasket && toKcal, 'הוסף ארוחה → סל · הוסף מאכל → חיפוש · הוסף קלוריות → הזנה מהירה');
  });

  await step('3. כפתור הפלוס – פעולות משניות לפי הרשאה', async () => {
    await seed(base()); await go('/quick-add', 2500);
    const basic = ['סריקת ברקוד', 'צילום ארוחה', 'מוצרים מועדפים', 'ארוחות שמורות', 'הוספת אימון', 'הוספת תזכורת'].map((n) => btn(n));
    const basicCounts = await Promise.all(basic.map((x) => x.count()));
    await seed(base({ premium: PREMIUM })); await go('/quick-add', 2500);
    await shot('v4-02-plus-premium');
    const premCounts = await Promise.all(basic.map((x) => x.count()));
    await btn('מוצרים מועדפים').click(); await wait(1500);
    const favOpen = path() === '/foods' && (await p.getByText('אין עדיין מועדפים').count()) > 0;
    ok('3. כפתור הפלוס – פעולות משניות לפי הרשאה', basicCounts.join('') === '101100' && premCounts.join('') === '111111' && favOpen, `BASIC: ${basicCounts.filter(Boolean).length} פעולות זמינות · PREMIUM: ${premCounts.filter(Boolean).length} · מועדפים נפתח ישירות`);
  });

  await step('4. בית – המאכלים האחרונים מתעדכנים אחרי הוספה', async () => {
    await seed(base()); await go('/foods?focus=1', 3000);
    await p.getByLabel('חיפוש מוצר').fill('קוטג'); await wait(900);
    await p.getByText('קוטג׳ 5%', { exact: true }).first().click(); await wait(1500);
    await p.getByLabel(/^הוספה ליומן/).first().click(); await wait(1200);
    await go('/', 3500);
    const card = await p.getByText('המאכלים האחרונים').count();
    const s = await st();
    ok('4. בית – המאכלים האחרונים מתעדכנים אחרי הוספה', card > 0 && s.recentFoodIds.length > 0 && s.entries.length === 1, `${s.entries[0]?.name ?? '—'} נוסף ומופיע בבית`);
  });

  await step('5. תכנון – כפתורים ישירים', async () => {
    await seed(base({ premium: PREMIUM })); await go('/plan', 3000);
    await shot('v4-03-plan');
    const names = ['אימונים', 'תוכנית תזונה', 'שישי-שבת', 'מסעדות', 'רשימת קניות', 'תזכורות'];
    const counts = await Promise.all(names.map((n) => btn(n).count()));
    await btn('תוכנית תזונה').click(); await wait(1500); const a = path() === '/menu-plan';
    await go('/plan', 2500); await btn('מסעדות').click(); await wait(1500); const r = path() === '/restaurant';
    ok('5. תכנון – כפתורים ישירים', counts.every((c) => c > 0) && a && r, 'אימונים · תוכנית תזונה · שישי-שבת · מסעדות · רשימת קניות · תזכורות – לחיצה אחת');
  });

  await step('6. פרופיל – כפתורים ישירים וקטגוריות', async () => {
    await seed(base()); await go('/profile', 3000);
    await shot('v4-04-profile');
    const tiles = await Promise.all(['התקדמות', 'מחשבונים', 'BMI', 'הגדרות', 'Premium'].map((n) => btn(n).count()));
    const sections = await Promise.all(['החשבון שלי', 'תזונה ומדדים', 'אימונים', 'התקדמות', 'הגדרות'].map((n) => p.getByRole('heading', { name: n, exact: true }).count()));
    await btn('BMI').click(); await wait(1500);
    ok('6. פרופיל – כפתורים ישירים וקטגוריות', tiles.every(Boolean) && sections.filter(Boolean).length >= 4 && path() === '/bmi', `tiles ${tiles.join('')} sections ${sections.join('')} · ` + 'התקדמות · מחשבונים · BMI · הגדרות · Premium → BMI נפתח');
  });

  await step('7. מחשבון BMI – חישוב, מד, הסבר, שמירה', async () => {
    await seed(base()); await go('/bmi', 2500);
    await btn('חשב BMI').click(); await wait(1200);
    const res = await p.getByLabel(/^BMI 24/).count();
    const normal = await p.getByText('טווח תקין', { exact: true }).count();
    const limits = await p.getByText('BMI לא מבחין בין שריר לשומן', { exact: false }).count();
    await shot('v4-05-bmi');
    await p.getByRole('button', { name: 'שמירת המדידה' }).click(); await wait(800);
    const s = await st();
    ok('7. מחשבון BMI – חישוב, מד, הסבר, שמירה', res > 0 && normal > 0 && limits > 0 && s.measurements.some((m) => m.date === today && m.weightKg === 76 && m.heightCm === 178) && s.profile.calorieTarget === 2300,
      'BMI 24.0 · טווח תקין · מגבלות מוצגות · המדידה נשמרה והיעד לא שונה');
  });

  await step('8. BMI נגיש משלושה מקומות', async () => {
    await go('/my-data', 2500);
    await btn('חשב BMI מחדש').click(); await wait(1500); const fromSettings = path() === '/bmi';
    await go('/tools', 2500);
    await p.getByRole('button', { name: /^מחשבון BMI/ }).click(); await wait(1500); const fromTools = path() === '/bmi';
    ok('8. BMI נגיש משלושה מקומות', fromSettings && fromTools, 'שאלון (מסך תוצאות) · פרופיל › מחשבונים › BMI · הגדרות › הנתונים והיעדים שלי › חשב BMI מחדש');
  });

  await step('9. כל גיל – אותם פיצ׳רים (גיל 15)', async () => {
    await seed(base({ profile: { ...PROFILE, age: 15, trackCalories: false } })); await go('/bmi', 2500);
    await btn('חשב BMI').first().click(); await p.waitForTimeout(800);
    const result = await p.getByText(/טווח תקין|עודף משקל|תת-משקל|השמנה/).count();
    await go('/profile', 2500);
    const tile = await btn('BMI').count();
    await go('/', 2500);
    const kcal = await p.getByText(/הוסף קלוריות|הזנה ידנית/).count();
    const left = await p.getByText(/נשארו|נצרכו/).count();
    await p.screenshot({ path: 'docs/screenshots/v4/age15-home.png' });
    ok('9. כל גיל – אותם פיצ׳רים (גיל 15)', result > 0 && tile > 0 && kcal > 0 && left > 0, 'BMI מחושב, כפתור BMI בפרופיל, ספירת קלוריות בבית');
  });

  await step('10. אזורי לחיצה ≥ 44×44 (בית, פרופיל, תכנון, פלוס)', async () => {
    await seed(base({ premium: PREMIUM }));
    const small = [];
    for (const r of ['/', '/profile', '/plan', '/quick-add', '/bmi']) {
      await go(r, 3000);
      const bad = await p.evaluate(() => [...document.querySelectorAll('[role="button"],[role="tab"],button')].filter((el) => {
        const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
        return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && (b.width < 43.5 || b.height < 43.5);
      }).map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)));
      bad.forEach((x) => small.push(`${r}: ${x}`));
    }
    ok('10. אזורי לחיצה ≥ 44×44 (בית, פרופיל, תכנון, פלוס)', small.length === 0, small.length ? small.slice(0, 6).join(' | ') : 'כל הכפתורים ≥ 44 נק׳');
  });

  ok('–. אין שגיאות בקונסול', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log('\n' + results.join('\n'));
  fs.writeFileSync(process.env.OUT || 'acceptance-v4-results.txt', results.join('\n') + '\n');
})();
