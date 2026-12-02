import type { Food, MealItem, PlannedMeal, PlannedWorkout } from '../data/types';
import type { MenuPlan, WorkoutProgram } from '../data/programs';
import { addDays, parseKey } from './dates';
import { computeFoodEntry, unitsFor } from './engine';
import { sumNutrients } from './nutrition';

export type NewWorkout = Omit<PlannedWorkout, 'id' | 'status'>;
export type NewMeal = Omit<PlannedMeal, 'id'>;

/** Training sessions for `weeks` weeks from `start`, on the chosen weekdays, rotating the program's sessions. */
export function programWorkouts(p: WorkoutProgram, start: string, weeks: number, days: number[], time: string | null): NewWorkout[] {
  const out: NewWorkout[] = [];
  const sorted = [...days].sort((a, b) => a - b);
  let k = 0;
  for (let d = 0; d < weeks * 7; d++) {
    const date = addDays(start, d);
    if (!sorted.includes(parseKey(date).getDay())) continue;
    const s = p.sessions[k++ % p.sessions.length]!;
    out.push({ date, time, name: s.name, muscles: s.muscles, durationMin: s.durationMin, notes: s.exercises.join('\n'), reminder: !!time, programId: `w:${p.id}` });
  }
  return out;
}

/** Resolve one menu line against the food list; null if the food or unit is missing (never guessed). */
export function menuItem(food: Food | undefined, unit: string, amount: number): MealItem | null {
  if (!food) return null;
  const u = unitsFor(food).find((x) => x.label === unit) ?? unitsFor(food)[0];
  if (!u) return null;
  const c = computeFoodEntry(food, amount, u);
  return { foodId: food.id, name: food.name, amount, unitLabel: u.label, grams: c.grams, nutrients: c.nutrients };
}

const MEAL_TITLE: Record<string, string> = { breakfast: 'ארוחת בוקר', lunch: 'ארוחת צהריים', dinner: 'ארוחת ערב', snack: 'ביניים' };

/** Planned meals for `nDays` days from `start`, rotating the plan's days. */
export function menuMeals(plan: MenuPlan, start: string, nDays: number, find: (id: string) => Food | undefined): NewMeal[] {
  const out: NewMeal[] = [];
  for (let d = 0; d < nDays; d++) {
    const day = plan.days[d % plan.days.length]!;
    const date = addDays(start, d);
    for (const [meal, lines] of Object.entries(day)) {
      const items = (lines ?? []).map(([id, unit, amount]) => menuItem(find(id), unit, amount)).filter((x): x is MealItem => !!x);
      if (items.length) out.push({ date, meal: meal as NewMeal['meal'], title: `${plan.name} · ${MEAL_TITLE[meal] ?? ''}`.trim(), items, source: 'program', programId: `m:${plan.id}` });
    }
  }
  return out;
}

/** Average day of a menu (for the preview); partial when a food has unknown values. */
export function menuDayTotals(plan: MenuPlan, find: (id: string) => Food | undefined) {
  const days = plan.days.map((day) => sumNutrients(Object.values(day).flatMap((lines) => (lines ?? []).map(([id, u, a]) => menuItem(find(id), u, a)).filter((x): x is MealItem => !!x).map((x) => x.nutrients))));
  const avg = (k: 'kcal' | 'protein' | 'carbs' | 'fat') => Math.round(days.reduce((t, d) => t + (d[k] ?? 0), 0) / days.length);
  return { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat') };
}
