// MIZRAHI PINTO – account creation. Creates a confirmed e-mail/password user server-side (no confirmation e-mail,
// so sign-up never depends on the shared project's mail quota), with input validation and per-IP rate limiting.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const email = String(b?.email ?? '').trim().toLowerCase();
  const password = String(b?.password ?? '');
  if (!EMAIL.test(email) || email.length > 254) return json({ error: 'invalid_email' }, 400);
  if (password.length < 8 || password.length > 72 || !/\d/.test(password) || !/[A-Za-zא-ת]/.test(password)) return json({ error: 'weak_password' }, 400);
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]!.trim() || 'unknown';
  const { data: allowed } = await admin.rpc('pinto_srv_signup_allowed', { client_ip: ip });
  if (allowed !== true) return json({ error: 'rate_limited' }, 429);
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { app: 'mizrahi-pinto' } });
  if (error) return json({ error: /already|registered|exists/i.test(error.message) ? 'already_registered' : 'signup_failed' }, /already|registered|exists/i.test(error.message) ? 409 : 500);
  return json({ ok: true });
});
