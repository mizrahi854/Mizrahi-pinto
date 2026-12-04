import { PREMIUM_CONFIG } from '../config/premium';

/**
 * Premium entitlement (local mechanism – NOT a secure commercial one: with no server the state lives on the device).
 * BASIC → (WhatsApp opened) PREMIUM_PENDING → (admin approval / one-time code) PREMIUM_ACTIVE.
 * Opening WhatsApp never proves a message was sent, so it can only ever lead to PENDING.
 */
export type PremiumStatus = 'BASIC' | 'PREMIUM_PENDING' | 'PREMIUM_ACTIVE';
export type PremiumSource = 'admin' | 'code' | 'dev';
export type ActivationCode = { code: string; createdAt: number; days: number | null; usedAt?: number };
export type PremiumRequest = { id: string; at: number; message: string };
export type PremiumState = {
  status: PremiumStatus;
  source?: PremiumSource;
  activatedAt?: number;
  /** YYYY-MM-DD – last day of access, null/undefined = no expiry */
  expiresAt?: string | null;
  requestedAt?: number;
  /** local test mode: unlocks every Premium feature on this device (development only) */
  devUnlock: boolean;
  requests: PremiumRequest[];
  codes: ActivationCode[];
};

export const defaultPremium: PremiumState = { status: 'BASIC', devUnlock: false, requests: [], codes: [] };

export type Feature =
  | 'nutritionPlan' | 'workoutPlan' | 'weeklyPlanner' | 'reminders' | 'restaurant' | 'shabbat' | 'reports'
  | 'advancedCalc' | 'measurementHistory' | 'shopping' | 'recipes' | 'challenges' | 'coach' | 'foodPhoto' | 'smartNotifications';

/** Every feature has a permission – hiding a button is never the only protection. */
export const FEATURE_INFO: Record<Feature, { title: string; desc: string }> = {
  nutritionPlan: { title: 'תוכנית תזונה אישית', desc: 'הכנסת תפריט קיים או בניית תוכנית חדשה לפי ההעדפות שלך.' },
  workoutPlan: { title: 'ניהול תוכנית אימונים', desc: 'לוח אימונים שבועי, האימון הבא ותזכורות.' },
  weeklyPlanner: { title: 'תכנון שבועי', desc: 'לוח שבועי מלא עם השוואה בין תכנון לביצוע.' },
  reminders: { title: 'תזכורות מותאמות אישית', desc: 'תזכורות קימה, אימון, ארוחות ועוד – בשעות ובימים שלך.' },
  restaurant: { title: 'מצב מסעדה', desc: 'תכנון יציאה למסעדה, מנות מועדפות ותיעוד ביומן.' },
  shabbat: { title: 'תוכנית שישי ושבת', desc: 'ארוחות משפחתיות, רשימת קניות ושקט בשבת.' },
  reports: { title: 'דוחות והתקדמות', desc: 'גרפים, סיכומים שבועיים וחודשיים ומדדי התמדה.' },
  advancedCalc: { title: 'מחשבונים מתקדמים', desc: 'BMI, BMR ו-TDEE למבוגרים עם הסברים.' },
  measurementHistory: { title: 'היסטוריית מדדים', desc: 'מעקב מדידות לאורך שבוע, חודש, שנה ועוד.' },
  shopping: { title: 'רשימת קניות', desc: 'רשימה מהתוכנית ומהמתכונים שלך.' },
  recipes: { title: 'המלצות לארוחות', desc: 'מתכונים ורעיונות לארוחות לפי ההעדפות שלך.' },
  challenges: { title: 'אתגרים וימים לניצחון', desc: 'אתגרי התמדה עם רצפים.' },
  coach: { title: 'מאמן אישי', desc: 'ממתין לחיבור שירות – עדיין לא פעיל.' },
  foodPhoto: { title: 'זיהוי מזון מתמונה', desc: 'ממתין לחיבור שירות – עדיין לא פעיל.' },
  smartNotifications: { title: 'התראות חכמות', desc: 'התראות מותאמות לשגרה ולהעדפות שלך.' },
};

const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function addDaysKey(key: string, n: number) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(y!, m! - 1, d! + n);
  return todayKey(t);
}

/** Active Premium (not expired) or the local test unlock. */
export function hasPremium(p: PremiumState | undefined, today = todayKey()) {
  if (!p) return false;
  if (p.devUnlock) return true;
  if (p.status !== 'PREMIUM_ACTIVE') return false;
  return !p.expiresAt || p.expiresAt >= today;
}

export const can = (p: PremiumState | undefined, _feature: Feature, today = todayKey()) => hasPremium(p, today);

/** Status as shown to the user – an expired activation reads as BASIC. */
export function effectiveStatus(p: PremiumState | undefined, today = todayKey()): PremiumStatus {
  if (!p) return 'BASIC';
  if (p.status === 'PREMIUM_ACTIVE' && p.expiresAt && p.expiresAt < today) return 'BASIC';
  return p.status;
}

export function buildRequestMessage(name?: string | null, template: string = PREMIUM_CONFIG.requestMessage) {
  const n = (name ?? '').trim();
  const msg = template.replace('{name}', n || '—');
  return msg;
}

export function whatsappUrl(text: string, number: string = PREMIUM_CONFIG.whatsappNumber) {
  return `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp was opened: a request is now waiting for approval (never "received"). Active users stay active. */
export function markRequested(p: PremiumState, message: string, now = Date.now(), id = String(now)): PremiumState {
  const requests = [{ id, at: now, message }, ...p.requests].slice(0, 20);
  if (p.status === 'PREMIUM_ACTIVE') return { ...p, requests };
  return { ...p, status: 'PREMIUM_PENDING', requestedAt: now, requests };
}

export function activate(p: PremiumState, o: { source: PremiumSource; days?: number | null; expiresAt?: string | null }, now = Date.now(), today = todayKey()): PremiumState {
  const expiresAt = o.expiresAt !== undefined ? o.expiresAt : o.days ? addDaysKey(today, o.days) : null;
  return { ...p, status: 'PREMIUM_ACTIVE', source: o.source, activatedAt: now, expiresAt };
}

/** Back to BASIC. Nothing the user created is touched – only access changes, so re-activation restores everything. */
export function revoke(p: PremiumState): PremiumState {
  return { ...p, status: 'BASIC', source: undefined, expiresAt: null };
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeCode(rand: () => number = Math.random) {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[Math.floor(rand() * ALPHABET.length)]).join('');
  return `MP-${part()}-${part()}`;
}
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function addCode(p: PremiumState, days: number | null, now = Date.now(), rand?: () => number): { state: PremiumState; code: string } {
  let code = makeCode(rand);
  while (p.codes.some((c) => c.code === code)) code = makeCode(rand);
  return { state: { ...p, codes: [{ code, createdAt: now, days }, ...p.codes] }, code };
}

export type RedeemResult = { ok: true; state: PremiumState } | { ok: false; reason: 'invalid' | 'used' };
/** One-time codes: valid once, then marked as used. */
/** Small deterministic hash (FNV-1a, 2 rounds) so the shared code is not stored as plain text. Not a security boundary. */
export function codeHash(input: string): string {
  const n = normalizeCode(input);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < n.length; i++) {
    const c = n.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i * 31), 0x5bd1e995) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export const isSharedCode = (input: string, hashes: readonly string[] = PREMIUM_CONFIG.sharedCodeHashes) => !!normalizeCode(input) && hashes.includes(codeHash(input));

export function redeemCode(p: PremiumState, input: string, now = Date.now(), today = todayKey()): RedeemResult {
  const n = normalizeCode(input);
  // the shared code (sent by the admin over WhatsApp) works on every device
  if (isSharedCode(input)) return { ok: true, state: activate(p, { source: 'code', days: PREMIUM_CONFIG.defaultCodeDays }, now, today) };
  const c = p.codes.find((x) => normalizeCode(x.code) === n);
  if (!n || !c) return { ok: false, reason: 'invalid' };
  if (c.usedAt) return { ok: false, reason: 'used' };
  const codes = p.codes.map((x) => (x === c ? { ...x, usedAt: now } : x));
  return { ok: true, state: activate({ ...p, codes }, { source: 'code', days: c.days }, now, today) };
}
