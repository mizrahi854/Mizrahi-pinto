import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { useApp } from '@/store/useApp';
import { migrateState } from '@/store/defaults';
import { snapshotOf, resolve, hasData, LOCAL_ONLY } from './syncMerge';
import { activate, markRequested, revoke, defaultPremium } from './premium';

/**
 * Cloud sync (offline-first). The device store stays the source of truth for the UI; when signed in, the whole app
 * state is saved to `pinto_user_state` (RLS: only the owner can read/write it) a moment after every change, pulled on
 * sign-in, when the app comes back to the foreground and every minute while it is open. The server keeps automatic
 * backups (`pinto_state_backups`). Premium is read from `pinto_entitlements`, which only server functions can write.
 */
type Meta = { userId: string; base: string; dirty: boolean };
const META_KEY = 'mp-sync-meta';
let meta: Meta = { userId: '', base: '', dirty: true };
let metaLoaded: Promise<void> | null = null;
let applying = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let pulling: Promise<SyncResult> | null = null;
let pushing: Promise<boolean> | null = null;

export type SyncResult = 'adopted' | 'kept' | 'merged' | 'unchanged' | 'none' | 'error';
export type SyncStatus = { lastOkAt: number | null; lastError: string | null; pending: boolean };
let status: SyncStatus = { lastOkAt: null, lastError: null, pending: false };
const listeners = new Set<(s: SyncStatus) => void>();
const setStatus = (p: Partial<SyncStatus>) => { status = { ...status, ...p }; listeners.forEach((l) => l(status)); };
export const getSyncStatus = () => status;
export const onSyncStatus = (l: (s: SyncStatus) => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const loadMeta = () => (metaLoaded ??= AsyncStorage.getItem(META_KEY).then((v) => { if (v) meta = { ...meta, ...JSON.parse(v) }; }).catch(() => {}));
const saveMeta = () => AsyncStorage.setItem(META_KEY, JSON.stringify(meta)).catch(() => {});
const signedIn = () => { const s = useApp.getState().session; return s?.mode === 'supabase' ? s.userId : null; };

function changedData(s: Record<string, unknown>, prev: Record<string, unknown>) {
  for (const k of Object.keys(s)) if (!LOCAL_ONLY.has(k) && typeof s[k] !== 'function' && s[k] !== prev[k]) return true;
  return false;
}

export function startSync() {
  if (!supabase) return () => {};
  loadMeta();
  const unsub = useApp.subscribe((s, prev) => {
    if (applying || !s.hydrated || !prev.hydrated) return;
    if (!changedData(s as any, prev as any)) return;
    meta.dirty = true;
    saveMeta();
    if (signedIn()) schedulePush();
  });
  const web = Platform.OS === 'web' && typeof document !== 'undefined';
  const onVis = () => { if (document.visibilityState === 'visible') pull().catch(() => {}); else flush().catch(() => {}); };
  if (web) document.addEventListener('visibilitychange', onVis);
  const iv = setInterval(() => { if (!web || document.visibilityState === 'visible') pull().catch(() => {}); }, 60_000);
  return () => { unsub(); clearInterval(iv); if (web) document.removeEventListener('visibilitychange', onVis); };
}

function schedulePush() {
  setStatus({ pending: true });
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; push().catch(() => {}); }, 1200);
}

/** Save now (used before sign-out and when the app goes to the background). */
export async function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (signedIn() && meta.dirty) await push();
  else if (pushing) await pushing;
}

export async function push(): Promise<boolean> {
  if (pushing) { await pushing; if (!meta.dirty) return true; }
  pushing = (async () => {
    const sb = supabase; const uid = signedIn();
    if (!sb || !uid) return false;
    await loadMeta();
    meta.dirty = false;
    const device = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : Platform.OS;
    const { data, error } = await sb.from('pinto_user_state').upsert({ user_id: uid, state: { state: snapshotOf(useApp.getState() as any), version: 4 }, device }).select('updated_at').single();
    if (error || !data) { meta.dirty = true; saveMeta(); setStatus({ lastError: error?.message ?? 'save_failed', pending: true }); return false; }
    meta = { ...meta, userId: uid, base: data.updated_at };
    saveMeta();
    setStatus({ lastOkAt: Date.now(), lastError: null, pending: meta.dirty });
    return true;
  })();
  try { return await pushing; } finally { pushing = null; }
}

/** Pull the cloud copy and reconcile with this device. */
export function pull(): Promise<SyncResult> {
  return (pulling ??= doPull().finally(() => { pulling = null; }));
}

async function doPull(): Promise<SyncResult> {
  const sb = supabase; const uid = signedIn();
  if (!sb || !uid) return 'none';
  await loadMeta();
  if (pushing) await pushing;
  if (meta.userId !== uid) {
    // first sync of this account on this device: local data (e.g. from "continue without an account") is merged in
    meta = { userId: uid, base: '', dirty: true };
  }
  const { data, error } = await sb.from('pinto_user_state').select('state, updated_at').eq('user_id', uid).maybeSingle();
  if (error) { setStatus({ lastError: error.message }); return 'error'; }
  await syncEntitlement().catch(() => {});
  if (!data) { await push(); return 'kept'; }
  if (data.updated_at === meta.base) {
    if (meta.dirty) await push();
    setStatus({ lastOkAt: Date.now(), lastError: null });
    return 'unchanged';
  }
  const wrapped = data.state as { state?: Record<string, unknown>; version?: number };
  const remote = migrateState(wrapped?.state ?? {}, wrapped?.version ?? 4) as Record<string, unknown>;
  const local = snapshotOf(useApp.getState() as any);
  const localHasData = hasData(local);
  const r = resolve(local, remote, { localChangedAt: meta.dirty ? 2 : 0, remoteSavedAt: 2, base: meta.base ? 1 : 0, localHasData });
  if (r.state !== local) {
    applying = true;
    try { useApp.setState(r.state as any); useApp.getState().ensureWeeks?.(); } finally { applying = false; }
  }
  meta = { userId: uid, base: data.updated_at, dirty: r.push };
  saveMeta();
  if (r.push) await push();
  setStatus({ lastOkAt: Date.now(), lastError: null, pending: false });
  return !localHasData ? 'adopted' : r.push ? (r.state === local ? 'kept' : 'merged') : 'adopted';
}

/** Premium as granted by the server (code redeemed / admin approval / revoke). */
export async function syncEntitlement() {
  const sb = supabase;
  if (!sb || !signedIn()) return;
  const { data } = await sb.from('pinto_entitlements').select('status, source, expires_at').maybeSingle();
  if (!data) return;
  const p = useApp.getState().premium ?? defaultPremium;
  const live = data.status === 'PREMIUM_ACTIVE' && (!data.expires_at || new Date(data.expires_at) > new Date());
  let next = p;
  if (live && (p.status !== 'PREMIUM_ACTIVE' || p.expiresAt !== (data.expires_at ? String(data.expires_at).slice(0, 10) : null))) next = activate(p, { source: data.source === 'admin' ? 'admin' : 'code', expiresAt: data.expires_at ? String(data.expires_at).slice(0, 10) : null });
  else if (data.status === 'PREMIUM_PENDING' && p.status === 'BASIC') next = markRequested(p, '');
  else if (!live && data.source === 'admin' && p.status === 'PREMIUM_ACTIVE') next = revoke(p);
  if (next !== p) useApp.setState({ premium: next });
}

/** Forget the sync bookkeeping (after sign-out / account deletion). */
export async function resetSyncMeta() {
  meta = { userId: '', base: '', dirty: true };
  await AsyncStorage.removeItem(META_KEY).catch(() => {});
}

/** Server backups of this account (newest first) and restore. */
export async function listBackups() {
  if (!supabase || !signedIn()) return [];
  const { data } = await supabase.from('pinto_state_backups').select('id, created_at').order('created_at', { ascending: false }).limit(20);
  return (data ?? []) as { id: number; created_at: string }[];
}
export async function restoreBackup(id: number) {
  if (!supabase || !signedIn()) return false;
  const { data } = await supabase.from('pinto_state_backups').select('state').eq('id', id).single();
  const w = data?.state as { state?: Record<string, unknown>; version?: number } | undefined;
  if (!w?.state) return false;
  applying = true;
  try { useApp.setState(migrateState(w.state, w.version ?? 4) as any); } finally { applying = false; }
  meta.dirty = true;
  return push();
}

/** kept for the root layout */
export const pullOnLogin = pull;
