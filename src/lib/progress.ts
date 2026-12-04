import type { Challenge, FoodEntry, PlannedWorkout } from '../data/types';

export type ProgressRange = 7 | 30 | 90 | 180 | 365;
export type Progress = {
  workoutsDone: number;
  workoutsPlanned: number;
  /** done ÷ (done + planned-and-past) – never rewards eating less or weight change */
  consistency: number | null;
  activeHours: number;
  restDays: number;
  daysLogged: number;
  tasksDone: number;
  tasksTotal: number;
};

const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(y!, m! - 1, d! + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

/** Weight-independent progress for the last N days (inclusive of today). */
export function progressFor(range: number, today: string, workouts: PlannedWorkout[], entries: FoodEntry[], challenges: Challenge[]): Progress {
  const from = addDays(today, -(range - 1));
  const inR = (d: string) => d >= from && d <= today;
  const ws = workouts.filter((w) => inR(w.date) && !w.rest);
  const done = ws.filter((w) => w.status === 'done');
  const due = ws.filter((w) => w.status === 'done' || w.status === 'planned' || w.status === 'skipped').filter((w) => w.date < today || w.status === 'done');
  const logged = new Set(entries.filter((e) => inR(e.date)).map((e) => e.date));
  let tasksDone = 0;
  let tasksTotal = 0;
  for (const c of challenges) {
    for (let i = 0; i < range; i++) {
      const d = addDays(today, -i);
      if (d < c.startDate || d > c.endDate || c.restDays.includes(d)) continue;
      tasksTotal += c.tasks.length;
      tasksDone += Math.min(c.tasks.length, c.log[d]?.length ?? 0);
    }
  }
  return {
    workoutsDone: done.length,
    workoutsPlanned: ws.length,
    consistency: due.length ? Math.round((done.length / due.length) * 100) : null,
    activeHours: Math.round((done.reduce((s, w) => s + (w.durationMin ?? 0), 0) / 60) * 10) / 10,
    restDays: workouts.filter((w) => inR(w.date) && w.rest).length,
    daysLogged: logged.size,
    tasksDone,
    tasksTotal,
  };
}
