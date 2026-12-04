import { useEffect } from 'react';
import { supabase, supabaseConfigured } from './supabase';
import { useApp } from '@/store/useApp';
import { uid } from './dates';
import { CLOUD } from '@/config/cloud';
import { pull, flush, resetSyncMeta } from './sync';
import { unsubscribePush } from './webPush';

/**
 * Auth facade: real e-mail/password accounts on the MIZRAHI PINTO backend. Accounts are created by the pinto-signup
 * server function (validated, rate-limited); data then syncs to the cloud. "Continue without an account" keeps
 * everything on this device only, and the UI says so.
 */
export function useAuthListener() {
  const setSession = useApp((s) => s.setSession);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u) setSession({ mode: 'supabase', userId: u.id, email: u.email ?? undefined, emailConfirmed: !!u.email_confirmed_at });
    });
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      if (u) setSession({ mode: 'supabase', userId: u.id, email: u.email ?? undefined, emailConfirmed: !!u.email_confirmed_at });
    });
    return () => data.subscription.unsubscribe();
  }, [setSession]);
}

export const validateEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
export const validatePassword = (p: string) => (p.length < 8 ? 'לפחות 8 תווים' : !/\d/.test(p) || !/[A-Za-zא-ת]/.test(p) ? 'שלב אותיות ומספרים' : null);

type Result = { ok: true; needsVerification?: boolean } | { ok: false; error: string };

const heError = (m: string) =>
  /invalid login|invalid_credentials/i.test(m) ? 'אימייל או סיסמה שגויים' : /already_registered|already registered/i.test(m) ? 'כתובת המייל כבר רשומה. אפשר להתחבר' : /weak_password/i.test(m) ? 'הסיסמה חלשה מדי: לפחות 8 תווים, אותיות ומספרים' : /invalid_email/i.test(m) ? 'כתובת מייל לא תקינה' : /rate_limited/i.test(m) ? 'יותר מדי ניסיונות, נסה שוב בעוד שעה' : /already registered/i.test(m) ? 'כתובת המייל כבר רשומה' : /rate/i.test(m) ? 'יותר מדי ניסיונות, נסה שוב בעוד מספר דקות' : /network|fetch/i.test(m) ? 'אין חיבור לשרת. בדוק את האינטרנט' : m;

export async function signUp(email: string, password: string): Promise<Result> {
  if (!supabase) {
    useApp.getState().setSession({ mode: 'local', userId: `local_${uid()}`, email });
    return { ok: true };
  }
  try {
    const r = await fetch(`${CLOUD.url}/functions/v1/pinto-signup`, { method: 'POST', headers: { apikey: CLOUD.publishableKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok || !body.ok) return { ok: false, error: heError(String(body.error ?? 'signup_failed') === 'signup_failed' ? 'ההרשמה נכשלה. נסה שוב' : String(body.error)) };
  } catch {
    return { ok: false, error: heError('network') };
  }
  return signIn(email, password);
}

export async function signIn(email: string, password: string): Promise<Result> {
  if (!supabase) {
    useApp.getState().setSession({ mode: 'local', userId: `local_${uid()}`, email });
    return { ok: true };
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) return { ok: false, error: heError(error?.message ?? 'invalid login') };
  useApp.getState().setSession({ mode: 'supabase', userId: data.user.id, email: data.user.email ?? undefined, emailConfirmed: !!data.user.email_confirmed_at });
  // bring this account's cloud data to the device (merges anything created before signing in)
  await pull().catch(() => {});
  return { ok: true };
}

export async function resetPassword(email: string): Promise<Result> {
  if (!supabase) return { ok: false, error: 'איפוס סיסמה דורש חיבור לשרת (Supabase) שעדיין לא הוגדר.' };
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  return error ? { ok: false, error: heError(error.message) } : { ok: true };
}

export async function resendVerification(email: string): Promise<Result> {
  if (!supabase) return { ok: false, error: 'אימות מייל דורש חיבור לשרת.' };
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
  return error ? { ok: false, error: heError(error.message) } : { ok: true };
}

export function continueLocal() {
  useApp.getState().setSession({ mode: 'local', userId: `local_${uid()}` });
}

export async function signOut() {
  // save everything to the cloud first, then remove this account's data from the device
  const cloud = useApp.getState().session?.mode === 'supabase';
  if (cloud) {
    await flush().catch(() => {});
    await unsubscribePush().catch(() => {});
  }
  await supabase?.auth.signOut().catch(() => {});
  if (cloud) {
    useApp.getState().resetAll();
    await resetSyncMeta();
  }
  useApp.getState().setSession(null);
}

/** Deletes the server account and all its data via a server function (service key never in the app), then wipes the device. */
export async function deleteAccount(): Promise<Result> {
  if (supabase && useApp.getState().session?.mode === 'supabase') {
    await unsubscribePush().catch(() => {});
    const { error } = await supabase.functions.invoke('pinto-delete-account', { method: 'POST' });
    if (error) return { ok: false, error: 'מחיקת החשבון בשרת נכשלה. נסה שוב.' };
    await supabase.auth.signOut().catch(() => {});
    await resetSyncMeta();
  }
  useApp.getState().resetAll();
  useApp.getState().setSession(null);
  return { ok: true };
}

export { supabaseConfigured };
