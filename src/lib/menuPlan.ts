/**
 * Text → plan parsing and plan building (pure, unit tested). Nothing here pretends to read PDFs or photos –
 * document/image parsing needs an OCR/AI service, which is not connected.
 */
import type { MuscleGroup, Recipe, WorkoutTemplate } from '../data/types';

// JS \b does not understand Hebrew letters – use an explicit terminator lookahead instead
const END = '(?=$|[\\s:–—\\-])';
const DAY_WORDS: [number, RegExp][] = [
  [0, new RegExp(`^(יום\\s*)?(ראשון|א['׳])${END}`)], [1, new RegExp(`^(יום\\s*)?(שני|ב['׳])${END}`)], [2, new RegExp(`^(יום\\s*)?(שלישי|ג['׳])${END}`)], [3, new RegExp(`^(יום\\s*)?(רביעי|ד['׳])${END}`)],
  [4, new RegExp(`^(יום\\s*)?(חמישי|ה['׳])${END}`)], [5, new RegExp(`^(יום\\s*)?(שישי|ו['׳])${END}`)], [6, new RegExp(`^(יום\\s*)?(שבת|ש['׳])${END}`)],
];
/** planned meals built at the end of the questionnaire (locked on BASIC until Premium is active) */
export const ONBOARDING_MENU_ID = 'onboarding-menu';
export type MenuMeal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
const MEAL_WORDS: [MenuMeal, RegExp][] = [
  ['breakfast', /^(ארוחת\s*)?(בוקר)/], ['lunch', /^(ארוחת\s*)?(צהריים|צהרים)/], ['dinner', /^(ארוחת\s*)?(ערב)/], ['snack', /^(ארוחת\s*)?(ביניים|נשנוש|חטיף|אחה״צ|אחה"צ|ערב\s*מאוחר)/],
];
export type ParsedMeal = { day: number; meal: MenuMeal; time: string | null; text: string };

const cleanLine = (l: string) => l.replace(/^[\s\-–—•*·\d.)]+/, '').trim();
const stripHead = (l: string) => l.replace(/^[\s\-–—•*·]+/, '').trim();
const TIME_RE = /(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/;
const timeIn = (l: string) => { const m = l.match(TIME_RE); return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null; };

/**
 * Understands free text such as:
 *   ראשון
 *   בוקר: 2 ביצים, פרוסת לחם  08:00
 *   צהריים - חזה עוף 150 ג׳ ואורז
 * A day line sets the day; a meal word sets the meal; anything else is added to the current meal.
 * Lines before any day apply to every day (a "daily" menu).
 */
export function parseMenuText(text: string): ParsedMeal[] {
  const out: ParsedMeal[] = [];
  let day: number | null = null;
  let meal: MenuMeal = 'breakfast';
  const push = (d: number | null, m: MenuMeal, t: string, time: string | null) => {
    const body = t.trim();
    if (!body) return;
    const days = d == null ? [0, 1, 2, 3, 4, 5, 6] : [d];
    for (const dd of days) {
      const ex = out.find((x) => x.day === dd && x.meal === m);
      if (ex) { ex.text += `, ${body}`; ex.time ??= time; } else out.push({ day: dd, meal: m, time, text: body });
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = stripHead(raw);
    if (!line) continue;
    const dm = DAY_WORDS.find(([, re]) => re.test(line));
    // a day line is short and has no content beyond optional ":" / "-"
    if (dm && line.replace(dm[1], '').replace(/^[\s:–—\-]+/, '').length === 0) { day = dm[0]; continue; }
    const mm = MEAL_WORDS.find(([, re]) => re.test(line));
    if (mm) {
      meal = mm[0];
      const rest = line.replace(mm[1], '').replace(/^[\s:–—\-]+/, '');
      const t = timeIn(rest);
      push(day, meal, rest.replace(TIME_RE, '').trim(), t);
      continue;
    }
    push(day, meal, cleanLine(line), timeIn(line));
  }
  return out.sort((a, b) => a.day - b.day);
}

const MUSCLE_WORDS: [MuscleGroup, RegExp][] = [
  ['chest', /חזה/], ['back', /גב/], ['shoulders', /כתפ/], ['legs', /רגל/], ['biceps', /(יד\s*קדמית|דו.?ראשי)/], ['triceps', /(יד\s*אחורית|תלת.?ראשי)/],
  ['abs', /בטן/], ['cardio', /(אירובי|ריצה|קרדיו|הליכה)/], ['full', /גוף\s*מלא/], ['glutes', /(ישבן|עכוז)/], ['mobility', /(גמישות|מתיחות|יוגה)/],
];
/** "ראשון — חזה ויד קדמית" / "שלישי: מנוחה" → weekly template. Days not mentioned stay empty. */
export function parseWorkoutText(text: string, defaultTime: string | null = null): WorkoutTemplate[] {
  const out = new Map<number, WorkoutTemplate>();
  for (const raw of text.split(/\r?\n/)) {
    const line = stripHead(raw);
    const dm = DAY_WORDS.find(([, re]) => re.test(line));
    if (!dm) continue;
    const rest = line.replace(dm[1], '').replace(/^[\s:–—\-]+/, '').trim();
    if (!rest) continue;
    const time = timeIn(rest) ?? defaultTime;
    const name = rest.replace(TIME_RE, '').replace(/[\s:–—\-]+$/, '').trim();
    if (/מנוחה/.test(name)) { out.set(dm[0], { day: dm[0], name: 'יום מנוחה', muscles: [], time: null, rest: true }); continue; }
    const muscles = MUSCLE_WORDS.filter(([, re]) => re.test(name)).map(([m]) => m);
    out.set(dm[0], { day: dm[0], name, muscles, time, durationMin: 60 });
  }
  return [...out.values()].sort((a, b) => a.day - b.day);
}

export type BuildOpts = {
  days: number[];
  meals: MenuMeal[];
  foodPrefs: string[];
  allergies: string[];
  dislikes?: string[];
  maxMinutes?: number | null;
};
export type BuiltMeal = { day: number; meal: MenuMeal; title: string; recipeId: string };

/** Picks recipes that respect allergies/dislikes/preferences/time, rotating them for variety. */
export function buildMenu(recipes: Recipe[], o: BuildOpts): BuiltMeal[] {
  const ok = (r: Recipe) =>
    !r.allergens.some((a) => o.allergies.includes(a)) &&
    !(o.dislikes ?? []).some((d) => d && (r.name.includes(d) || r.tags.includes(d))) &&
    (o.maxMinutes == null || r.minutes <= o.maxMinutes) &&
    o.foodPrefs.filter((p) => ['צמחוני', 'טבעוני', 'ללא גלוטן'].includes(p)).every((p) => r.tags.includes(p) || (p === 'ללא גלוטן' && !r.allergens.includes('גלוטן')) || (p === 'טבעוני' && r.tags.includes('צמחוני') && !r.allergens.some((a) => ['חלב', 'ביצים'].includes(a))));
  const out: BuiltMeal[] = [];
  const cursor: Partial<Record<MenuMeal, number>> = {};
  for (const day of [...o.days].sort()) {
    for (const meal of o.meals) {
      const pool = recipes.filter((r) => (meal === 'snack' ? r.meal === 'snack' : r.meal === meal) && ok(r));
      if (!pool.length) continue;
      const i = cursor[meal] ?? 0;
      const r = pool[i % pool.length]!;
      cursor[meal] = i + 1;
      out.push({ day, meal, title: r.name, recipeId: r.id });
    }
  }
  return out;
}
