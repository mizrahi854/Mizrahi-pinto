/**
 * Pure merge rules for cloud sync (no I/O – unit tested).
 * The whole app state is one JSON document per user. When both this device and the cloud changed since the last
 * sync, lists of records with an `id` are merged by id (nothing is lost), keyed maps are merged key by key, and for
 * everything else the most recently saved side wins.
 */
export type Snapshot = Record<string, unknown>;

/** state keys never sent to the cloud (device-only / runtime) */
export const LOCAL_ONLY = new Set(['session', 'hydrated', 'logCtx']);

export function snapshotOf(state: Record<string, unknown>): Snapshot {
  const out: Snapshot = {};
  for (const [k, v] of Object.entries(state)) if (typeof v !== 'function' && !LOCAL_ONLY.has(k)) out[k] = v;
  return JSON.parse(JSON.stringify(out));
}

const isIdList = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === 'object' && typeof (x as any).id === 'string');
const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Merge two id-lists; on the same id the preferred side wins. Order: preferred first, then the rest. */
export function mergeById<T extends { id: string }>(preferred: T[], other: T[]): T[] {
  const seen = new Set(preferred.map((x) => x.id));
  return [...preferred, ...other.filter((x) => !seen.has(x.id))];
}

/**
 * Decide what the device should hold after pulling the cloud copy.
 * - local untouched since the last sync → take the cloud copy as is (deletions on other devices are respected)
 * - cloud untouched since the last sync → keep local (it will be pushed)
 * - both changed → field-wise merge (newer side preferred)
 */
export function resolve(local: Snapshot, remote: Snapshot, o: { localChangedAt: number; remoteSavedAt: number; base: number; localHasData: boolean }): { state: Snapshot; push: boolean } {
  if (!o.localHasData) return { state: remote, push: false };
  if (o.localChangedAt <= o.base) return { state: remote, push: false };
  if (o.remoteSavedAt <= o.base) return { state: local, push: true };
  const localNewer = o.localChangedAt >= o.remoteSavedAt;
  const [pref, other] = localNewer ? [local, remote] : [remote, local];
  const out: Snapshot = { ...other, ...pref };
  for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const a = pref[k], b = other[k];
    if (isIdList(a) || isIdList(b)) out[k] = mergeById((a as any[]) ?? [], (b as any[]) ?? []);
    else if (isPlainObject(a) && isPlainObject(b) && k !== 'profile' && k !== 'settings' && k !== 'premium' && k !== 'notifPrefs') out[k] = { ...b, ...a };
  }
  return { state: out, push: true };
}

/** A device "has data" when the questionnaire was completed or anything was logged. */
export function hasData(s: Snapshot): boolean {
  return !!s.onboarded || (Array.isArray(s.entries) && s.entries.length > 0) || (Array.isArray(s.workouts) && (s.workouts as any[]).some((w) => w?.status === 'done'));
}
