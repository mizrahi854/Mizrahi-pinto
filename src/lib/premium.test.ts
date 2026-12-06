import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPremium, hasPremium, can, effectiveStatus, markRequested, activate, revoke, addCode, redeemCode, whatsappUrl, buildRequestMessage, FEATURE_INFO } from './premium';
import { PREMIUM_CONFIG } from '../config/premium';

test('BASIC has no premium access, every feature is mapped to a permission', () => {
  assert.equal(hasPremium(defaultPremium, '2026-12-04'), false);
  for (const f of Object.keys(FEATURE_INFO) as (keyof typeof FEATURE_INFO)[]) assert.equal(can(defaultPremium, f, '2026-12-04'), false);
});

test('opening WhatsApp only makes the request PENDING – never active', () => {
  const p = markRequested(defaultPremium, 'x', 1);
  assert.equal(p.status, 'PREMIUM_PENDING');
  assert.equal(hasPremium(p, '2026-12-04'), false);
});

test('admin activation, expiry and revoke keep the request history', () => {
  let p = markRequested(defaultPremium, 'x', 1);
  p = activate(p, { source: 'admin', days: 30 }, 2, '2026-12-04');
  assert.equal(p.expiresAt, '2027-01-03');
  assert.equal(hasPremium(p, '2027-01-03'), true);
  assert.equal(hasPremium(p, '2027-01-04'), false);
  assert.equal(effectiveStatus(p, '2027-01-04'), 'BASIC');
  p = revoke(p);
  assert.equal(p.status, 'BASIC');
  assert.equal(p.requests.length, 1);
});

test('active users stay active when they request again', () => {
  const p = markRequested(activate(defaultPremium, { source: 'admin' }), 'again', 5);
  assert.equal(p.status, 'PREMIUM_ACTIVE');
});

test('one-time code works once, is case/dash tolerant, and rejects unknown codes', () => {
  const { state, code } = addCode(defaultPremium, 7, 1);
  const bad = redeemCode(state, 'MP-0000-0000');
  assert.deepEqual(bad.ok, false);
  const ok = redeemCode(state, code.toLowerCase().replace(/-/g, ' '), 2, '2026-12-04');
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.state.status, 'PREMIUM_ACTIVE');
  assert.equal(ok.state.expiresAt, '2026-12-11');
  const again = redeemCode(ok.state, code);
  assert.deepEqual(again, { ok: false, reason: 'used' });
});

test('local test unlock opens everything', () => {
  assert.equal(hasPremium({ ...defaultPremium, devUnlock: true }, '2026-12-04'), true);
});

test('WhatsApp link: international number, URL-encoded Hebrew text', () => {
  const msg = buildRequestMessage('דני');
  const url = whatsappUrl(msg);
  assert.ok(url.startsWith('https://wa.me/972505120820?text='));
  assert.equal(decodeURIComponent(url.split('text=')[1]!), msg);
  assert.ok(msg.includes('דני'));
  assert.ok(!url.includes(' ') && !url.includes('\n'));
});

import { progressFor } from './progress';
test('progress metrics ignore weight and food quantity', () => {
  const w = (date: string, status: 'done' | 'planned' | 'skipped', extra = {}) => ({ id: date, date, time: null, name: 'x', muscles: [], status, ...extra }) as any;
  const p = progressFor(7, '2026-12-04', [w('2026-12-01', 'done', { durationMin: 90 }), w('2026-12-02', 'skipped'), w('2026-12-03', 'planned', { rest: true }), w('2026-12-05', 'planned')], [{ date: '2026-12-01' } as any, { date: '2026-12-01' } as any, { date: '2026-12-02' } as any], []);
  assert.equal(p.workoutsDone, 1);
  assert.equal(p.consistency, 50);
  assert.equal(p.activeHours, 1.5);
  assert.equal(p.restDays, 1);
  assert.equal(p.daysLogged, 2);
});

import { catEnabled, defaultNotifPrefs, inQuietHours, inShabbat, canDeliverNow, dedupe, daySummaryText, FORBIDDEN_PHRASES } from './notifRules';
test('notification categories: basic plan gets essentials only; modes behave', () => {
  assert.equal(catEnabled(defaultNotifPrefs, 'workout', false), false);
  assert.equal(catEnabled(defaultNotifPrefs, 'log_food', false), true);
  assert.equal(catEnabled(defaultNotifPrefs, 'workout', true), true);
  assert.equal(catEnabled({ ...defaultNotifPrefs, mode: 'basic' }, 'workout', true), false);
  assert.equal(catEnabled({ ...defaultNotifPrefs, mode: 'custom', custom: { water: false } }, 'water', true), false);
  assert.equal(catEnabled({ ...defaultNotifPrefs, mode: 'custom', custom: { water: false } }, 'workout', true), true);
});
test('quiet hours wrap midnight, Shabbat window, delivery gate, dedupe', () => {
  assert.equal(inQuietHours('23:30', '22:00', '07:00'), true);
  assert.equal(inQuietHours('06:59', '22:00', '07:00'), true);
  assert.equal(inQuietHours('07:00', '22:00', '07:00'), false);
  assert.equal(inShabbat(5, '15:59'), false);
  assert.equal(inShabbat(5, '16:00'), true);
  assert.equal(inShabbat(6, '19:59'), true);
  assert.equal(inShabbat(6, '20:00'), false);
  const ctx = { day: 6, hhmm: '10:00', quietEnabled: false, quietStart: '22:00', quietEnd: '07:00', muted: false };
  assert.equal(canDeliverNow(defaultNotifPrefs, ctx), false);
  assert.equal(canDeliverNow({ ...defaultNotifPrefs, shabbat: false }, ctx), true);
  assert.equal(canDeliverNow({ ...defaultNotifPrefs, shabbat: false }, { ...ctx, muted: true }), false);
  assert.equal(dedupe([{ id: 'a' }, { id: 'b' }, { id: 'a' }]).length, 2);
});
test('summary copy is neutral', () => {
  const t = daySummaryText({ kcal: 1980, target: 2000, workoutsDone: 1, numeric: true });
  for (const f of FORBIDDEN_PHRASES) assert.ok(!t.includes(f));
  assert.ok(t.includes('1,980') || t.includes('1980'));
  assert.ok(!daySummaryText({ kcal: 1980, target: 2000, workoutsDone: 0, numeric: false }).includes('1980'));
});

import { parseMenuText, parseWorkoutText, buildMenu } from './menuPlan';
import { RECIPES } from '../data/recipes';
test('menu text parsing: days, meals, times, daily menus', () => {
  const m = parseMenuText('ראשון\nבוקר: 2 ביצים, פרוסת לחם 08:00\nצהריים - חזה עוף 150 ג׳ ואורז\nשני\nערב: סלט וטונה');
  assert.equal(m.length, 3);
  assert.deepEqual(m[0], { day: 0, meal: 'breakfast', time: '08:00', text: '2 ביצים, פרוסת לחם' });
  assert.equal(m[1]!.meal, 'lunch');
  assert.equal(m[2]!.day, 1);
  const daily = parseMenuText('בוקר: יוגורט\nערב: סלט');
  assert.equal(daily.length, 14);
});
test('workout text parsing: muscles, rest day, time', () => {
  const t = parseWorkoutText('ראשון — חזה ויד קדמית 05:00\nשני — גב ויד אחורית\nשלישי — מנוחה\nרביעי — רגליים');
  assert.equal(t.length, 4);
  assert.deepEqual(t[0]!.muscles, ['chest', 'biceps']);
  assert.equal(t[0]!.time, '05:00');
  assert.equal(t[2]!.rest, true);
  assert.deepEqual(t[1]!.muscles, ['back', 'triceps']);
});
test('menu builder respects allergies and rotates recipes', () => {
  const b = buildMenu(RECIPES, { days: [0, 1, 2], meals: ['breakfast', 'lunch'], foodPrefs: [], allergies: ['ביצים'] });
  assert.ok(b.length > 0);
  for (const x of b) assert.ok(!RECIPES.find((r) => r.id === x.recipeId)!.allergens.includes('ביצים'));
});

test('shared activation code works on any device, case-insensitive, reusable', () => {
  const a = redeemCode(defaultPremium, '1306yr');
  assert.ok(a.ok && a.state.status === 'PREMIUM_ACTIVE');
  const b = redeemCode(defaultPremium, ' 1306-YR ');
  assert.ok(b.ok);
  assert.equal(redeemCode(defaultPremium, '1306YX').ok, false);
  assert.ok(!PREMIUM_CONFIG.sharedCodeHashes.includes('1306YR'), 'code is not stored as plain text');
});

test('WhatsApp request message carries the user name and the exact text', () => {
  const m = buildRequestMessage('Yanai Mizrahi');
  assert.ok(m.startsWith('היי, אני רוצה להפעיל Premium באפליקציית MIZRAHI FITNESS.\nהשם שלי: Yanai Mizrahi\n'));
  assert.ok(m.includes('אני מאשר לך לעלות את הסורון לסבתא ולנסוע עליו שם כשאני בתאילנד'));
  assert.ok(m.endsWith('או כל מקרה ממש חריג אחר'));
});
