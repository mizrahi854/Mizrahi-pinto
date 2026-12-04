// Integration tests against the real MIZRAHI PINTO backend (Supabase). Creates two throw-away users, checks auth,
// sync, row-level isolation, server-side Premium, push plumbing and account deletion, then deletes both users.
// Run: node scripts/integration-cloud.mjs   (uses the public URL + publishable key only)
import { createClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://epmefghiziadiymdlvhv.supabase.co';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_IdYXWWOV7uW926envp2o5Q_uOy9R4TP';
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { (cond ? pass++ : fail++); console.log(`${cond ? '✅' : '❌'} ${name}${info ? ' — ' + info : ''}`); };
const fn = (name, body, token) => fetch(`${URL}/functions/v1/${name}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const stamp = Date.now();
const A = { email: `pinto.test.a.${stamp}@example.com`, password: 'Test1234pinto' };
const B = { email: `pinto.test.b.${stamp}@example.com`, password: 'Test1234pinto' };

const weak = await fn('pinto-signup', { email: 'x@example.com', password: '123' });
ok('הרשמה דוחה סיסמה חלשה', weak.status === 400 && weak.body.error === 'weak_password');
const bad = await fn('pinto-signup', { email: 'not-an-email', password: 'Test1234pinto' });
ok('הרשמה דוחה מייל לא תקין', bad.status === 400 && bad.body.error === 'invalid_email');
const sa = await fn('pinto-signup', A); const sb = await fn('pinto-signup', B);
ok('הרשמת שני משתמשים', sa.body.ok && sb.body.ok, `${sa.status}/${sb.status}`);
const dup = await fn('pinto-signup', A);
ok('מייל כפול נדחה', dup.status === 409);

const ca = client(), cb = client();
const la = await ca.auth.signInWithPassword(A); const lb = await cb.auth.signInWithPassword(B);
ok('התחברות', !la.error && !lb.error, la.error?.message ?? '');
const ua = la.data.user.id, ub = lb.data.user.id;

const stateA = { state: { profile: { name: 'בודק', age: 30 }, entries: [{ id: 'e1', date: '2026-12-04', name: 'קוטג׳', nutrients: { kcal: 143 } }] }, version: 4 };
const up = await ca.from('pinto_user_state').upsert({ user_id: ua, state: stateA, device: 'test' });
ok('שמירת נתונים בענן', !up.error, up.error?.message ?? '');
const rd = await ca.from('pinto_user_state').select('state').eq('user_id', ua).single();
ok('קריאת הנתונים בחזרה', rd.data?.state?.state?.entries?.[0]?.nutrients?.kcal === 143);

const spy = await cb.from('pinto_user_state').select('*').eq('user_id', ua);
ok('משתמש ב׳ לא רואה את הנתונים של א׳ (RLS)', !spy.error && spy.data.length === 0);
const hijack = await cb.from('pinto_user_state').upsert({ user_id: ua, state: { x: 1 } });
ok('משתמש ב׳ לא יכול לכתוב לנתונים של א׳', !!hijack.error);
const anon = await client().from('pinto_user_state').select('*');
ok('גישה ללא התחברות לא מחזירה נתונים', (anon.data ?? []).length === 0);

const selfGrant = await ca.from('pinto_entitlements').upsert({ user_id: ua, status: 'PREMIUM_ACTIVE' });
ok('לקוח לא יכול להעניק לעצמו Premium', !!selfGrant.error);
const wrong = await ca.rpc('pinto_redeem_code', { code: 'WRONG1' });
ok('קוד שגוי נדחה בשרת', wrong.data === 'invalid');
const req = await ca.rpc('pinto_request_premium');
const ent1 = await ca.from('pinto_entitlements').select('status').single();
ok('בקשת WhatsApp → ממתין בלבד', req.data === 'ok' && ent1.data?.status === 'PREMIUM_PENDING');
const right = await ca.rpc('pinto_redeem_code', { code: '1306yr' });
const ent2 = await ca.from('pinto_entitlements').select('status').single();
ok('קוד 1306YR מפעיל Premium בשרת', right.data === 'ok' && ent2.data?.status === 'PREMIUM_ACTIVE');
const entB = await cb.from('pinto_entitlements').select('*');
ok('משתמש ב׳ לא רואה הרשאות של א׳', (entB.data ?? []).length === 0);
const adm = await cb.rpc('pinto_admin_set_premium', { target_email: B.email, active: true });
ok('משתמש רגיל לא יכול לאשר Premium (מנהל בלבד)', !!adm.error);

const vk = await client().rpc('pinto_vapid_public_key');
ok('מפתח VAPID ציבורי זמין', typeof vk.data === 'string' && vk.data.length > 60);
const t0 = await fn('pinto-push', { action: 'test' }, la.data.session.access_token);
ok('בדיקת התראה ללא מכשיר רשום → מוחזר שאין מנוי', t0.body.error === 'no_subscription');
const cronNo = await fn('pinto-push', { action: 'cron' });
ok('הפעלת תזמון בלי סוד נדחית', cronNo.status === 401);
const badSub = await ca.from('pinto_push_subscriptions').insert({ user_id: ua, endpoint: 'http://evil', p256dh: 'x', auth: 'y' });
ok('בדיקת קלט: endpoint חייב להיות https', !!badSub.error);
// a real P-256 key pair, as a browser would create – the server must encrypt + sign (VAPID) and contact the push service
const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fakeSub = await ca.from('pinto_push_subscriptions').insert({ user_id: ua, endpoint: `https://fcm.googleapis.com/fcm/send/pinto-test-${stamp}`, p256dh: b64u(ecdh.getPublicKey()), auth: b64u(crypto.randomBytes(16)), tz: 'Asia/Jerusalem' });
ok('רישום מכשיר להתראות', !fakeSub.error, fakeSub.error?.message ?? '');
const t1 = await fn('pinto-push', { action: 'test' }, la.data.session.access_token);
const after = await ca.from('pinto_push_subscriptions').select('fail_count');
ok("שרת ההתראות מצפין, חותם ושולח לשירות ה-Push (FCM ענה בקוד HTTP למנוי הבדיקה)", t1.body.devices === 1 && typeof t1.body.pushService?.[0] === "number" && ((after.data ?? []).length === 0 || after.data[0].fail_count === 1), JSON.stringify(t1.body));
const subB = await cb.from('pinto_push_subscriptions').select('*');
ok('משתמש ב׳ לא רואה מכשירים של א׳', (subB.data ?? []).length === 0);

const del = await fn('pinto-delete-account', {}, la.data.session.access_token);
ok('מחיקת חשבון א׳', del.body.ok === true);
const relog = await client().auth.signInWithPassword(A);
ok('אחרי מחיקה אי אפשר להתחבר', !!relog.error);
const delB = await fn('pinto-delete-account', {}, lb.data.session.access_token);
ok('ניקוי משתמש ב׳', delB.body.ok === true);

console.log(`\n${pass} עברו · ${fail} נכשלו`);
process.exit(fail ? 1 : 0);
