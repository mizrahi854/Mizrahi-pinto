// MIZRAHI PINTO – delete the calling user's account and all their data (every pinto_* row cascades from auth.users).
// The service-role key exists only in the Edge Function environment, never in the app.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return json({ error: 'unauthorized' }, 401);
  // remove MIZRAHI PINTO data explicitly (also covered by cascade)
  for (const t of ['pinto_push_log', 'pinto_push_subscriptions', 'pinto_state_backups', 'pinto_user_state', 'pinto_entitlements']) await admin.from(t).delete().eq('user_id', user.id);
  // the auth account itself is removed only if it was created by MIZRAHI PINTO
  if (user.user_metadata?.app === 'mizrahi-pinto') {
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) return json({ error: 'delete_failed' }, 500);
  }
  return json({ ok: true });
});
