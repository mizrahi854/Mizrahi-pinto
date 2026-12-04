import React, { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Section, ListItem, Row, T, Card, Chip, Badge, Button, toast } from '@/components/ui';
import { DarkSwitch } from '@/components/glass';
import { useApp } from '@/store/useApp';
import { useCan } from '@/components/Gate';
import { NOTIF_CATS, catEnabled, defaultNotifPrefs, type NotifMode } from '@/lib/notifRules';
import { getPermission, requestPermission, webNotificationsAvailable, type PermState } from '@/lib/notifications';
import { space } from '@/theme/tokens';
import { pushSupport, subscribePush, sendTestPush, pushReasonText } from '@/lib/webPush';

const MODES: { key: NotifMode; label: string; desc: string }[] = [
  { key: 'basic', label: 'בסיסי', desc: 'התראות חשובות בלבד' },
  { key: 'smart', label: 'חכם', desc: 'מותאמות לשגרה ולהעדפות שלך' },
  { key: 'custom', label: 'מותאם אישית', desc: 'שליטה מלאה בכל קטגוריה' },
];

/** "ההתראות שלי": per-category switches, three modes, quiet hours, Shabbat mode, snooze, permission status. */
export default function NotifSettings() {
  const prefs = useApp((s) => s.notifPrefs ?? defaultNotifPrefs);
  const setPrefs = useApp((s) => s.setNotifPrefs);
  const settings = useApp((s) => s.settings);
  const updateSettings = useApp((s) => s.updateSettings);
  const setNotifPerm = useApp((s) => s.setNotifPerm);
  const smartOk = useCan('smartNotifications');
  const [perm, setPerm] = useState<PermState>('undetermined');
  useEffect(() => { getPermission().then(setPerm); }, []);

  const ask = async () => {
    const p = await requestPermission();
    setPerm(p);
    setNotifPerm(p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'unknown');
    if (p === 'denied') toast('ההתראות כבויות – ההודעות ימשיכו להופיע בתוך האפליקציה');
  };
  const web = Platform.OS === 'web';
  const signedIn = useApp((s) => s.session?.mode === 'supabase');
  const [pushState, setPushState] = useState<string>('checking');
  const [testing, setTesting] = useState(false);
  useEffect(() => {
    if (!web) return;
    if (!signedIn) return setPushState('signed-out');
    const sup = pushSupport();
    if (sup !== 'ok') return setPushState(sup);
    if (perm !== 'granted') return setPushState('permission');
    subscribePush().then((r) => setPushState(r.ok ? 'ok' : r.reason ?? 'error'), () => setPushState('error'));
  }, [web, signedIn, perm]);
  const test = async () => {
    if (perm !== 'granted') { await ask(); }
    setTesting(true);
    const r = await sendTestPush().catch((e) => ({ ok: false, reason: String(e) }));
    setTesting(false);
    if (r.ok) { setPushState('ok'); toast('נשלחה התראת בדיקה מהשרת'); }
    else toast(pushReasonText(r.reason));
  };

  return (
    <Screen title="ההתראות שלי">
      <Card style={{ gap: 8 }}>
        <Row><T.Body style={{ flex: 1 }}>הרשאת התראות</T.Body>
          <Badge text={{ granted: 'מאושרת', denied: 'כבויה', undetermined: 'טרם אושרה', unsupported: 'לא זמינה כאן' }[perm]} tone={perm === 'granted' ? 'accent' : 'warn'} />
        </Row>
        {perm === 'undetermined' && <Button title="הפעל התראות" onPress={ask} />}
        {perm === 'denied' && <><T.Muted>התראות כבויות. אפשר להמשיך להשתמש באפליקציה כרגיל – ההתראות יופיעו במרכז ההתראות.</T.Muted>{!web && <Button title="פתח הגדרות מערכת" variant="soft" onPress={() => Linking.openSettings()} />}</>}
        {perm === 'unsupported' && <T.Muted>{web ? 'בדפדפן הזה אין תמיכה בהתראות. באייפון יש להוסיף את האתר למסך הבית (iOS 16.4 ומעלה).' : 'המכשיר לא תומך בהתראות.'}</T.Muted>}
        {web && !webNotificationsAvailable() && <T.Caption>התזכורות מוצגות בתוך האפליקציה בלבד.</T.Caption>}
      </Card>
      {web && (
        <Card style={{ gap: 8, marginTop: space.md }}>
          <Row><T.Body style={{ flex: 1 }}>התראות כשהאפליקציה סגורה</T.Body>
            <Badge text={pushState === 'ok' ? 'פעיל' : pushState === 'checking' ? 'בודק…' : 'לא פעיל'} tone={pushState === 'ok' ? 'accent' : 'warn'} />
          </Row>
          <T.Caption>{pushState === 'ok' ? 'המכשיר רשום בשרת. תזכורות, סיכום יומי ושבועי יישלחו גם כשהאפליקציה סגורה, לפי ההגדרות, השעות השקטות ומצב שבת. אין צלצול של שעון מעורר – זו התראה רגילה של המערכת.' : pushReasonText(pushState === 'checking' ? undefined : pushState)}</T.Caption>
          <Button title="שלח התראת בדיקה" variant="soft" loading={testing} onPress={test} />
        </Card>
      )}

      <Section title="מצב התראות">
        {MODES.map((m) => (
          <ListItem key={m.key} icon="bell" title={m.label} subtitle={m.key !== 'basic' && !smartOk ? `${m.desc} · דורש Premium` : m.desc}
            right={<Chip label={prefs.mode === m.key ? 'נבחר' : 'בחר'} active={prefs.mode === m.key} onPress={() => { if (m.key !== 'basic' && !smartOk) return router.push('/premium'); setPrefs({ mode: m.key }); }} />} />
        ))}
        {!smartOk && <T.Caption>בתוכנית החינמית פעילות התראות חיוניות בלבד: תיעוד תזונה וסיכום היום.</T.Caption>}
      </Section>

      <Section title="קטגוריות">
        {NOTIF_CATS.map((c) => {
          const locked = c.premium && !smartOk;
          const on = catEnabled(prefs, c.key, smartOk);
          return (
            <Row key={c.key} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
              <View style={{ flex: 1 }}><T.Body>{c.label}</T.Body>{locked && <T.Caption>Premium</T.Caption>}</View>
              <DarkSwitch value={on} label={c.label}
                onChange={(v) => { if (locked) return router.push('/premium'); if (prefs.mode !== 'custom') { setPrefs({ mode: 'custom', custom: { ...prefs.custom, [c.key]: v } }); toast('עברת למצב מותאם אישית'); } else setPrefs({ custom: { ...prefs.custom, [c.key]: v } }); }} />
            </Row>
          );
        })}
      </Section>

      <Section title="סיכומים">
        <Card><Row style={{ justifyContent: 'space-between' }}><T.Body style={{ flex: 1 }}>הצג מספרים בסיכום היומי</T.Body><DarkSwitch value={prefs.numericSummary} onChange={(v) => setPrefs({ numericSummary: v })} label="מספרים בסיכום" /></Row>
          <T.Caption>הסיכום ניטרלי – בלי לחץ על יתרות ובלי עידוד לדלג על ארוחות.</T.Caption></Card>
      </Section>

      <Section title="שקט ושבת">
        <Card style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>שעות שקטות</T.Body><DarkSwitch value={settings.quietEnabled} onChange={(v) => updateSettings({ quietEnabled: v })} label="שעות שקטות" /></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Muted>מ-</T.Muted><Row>{['21:00', '22:00', '23:00'].map((t) => <Chip key={t} label={t} active={settings.quietStart === t} onPress={() => updateSettings({ quietStart: t })} />)}</Row></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Muted>עד</T.Muted><Row>{['06:00', '07:00', '08:00'].map((t) => <Chip key={t} label={t} active={settings.quietEnd === t} onPress={() => updateSettings({ quietEnd: t })} />)}</Row></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Body style={{ flex: 1 }}>מצב שבת – ללא התראות</T.Body><DarkSwitch value={prefs.shabbat} onChange={(v) => setPrefs({ shabbat: v })} label="מצב שבת" /></Row>
          <T.Caption>שבת: משישי 16:00 ועד מוצאי שבת (בקירוב, ללא נתוני מיקום).</T.Caption>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>דחייה</T.Body><Row>{[30, 60, 120].map((m) => <Chip key={m} label={`${m} דק׳`} active={prefs.snoozeMin === m} onPress={() => setPrefs({ snoozeMin: m })} />)}</Row></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Body style={{ flex: 1 }}>צליל</T.Body><DarkSwitch value={prefs.sound} onChange={(v) => setPrefs({ sound: v })} label="צליל" /></Row>
        </Card>
      </Section>

      <Section title="תזמון">
        <ListItem icon="alarm" title="תזכורות אישיות" subtitle="שעה, ימים, שם, צליל והפעלה לכל תזכורת" onPress={() => router.push('/alarm')} />
        <ListItem icon="bell" title="מרכז התראות" onPress={() => router.push('/notifications')} />
      </Section>
      <T.Caption style={{ marginTop: space.md, textAlign: 'center' }}>בוטלה התראה? היא לא תישלח שוב. אין התראות כפולות על אותו אירוע.</T.Caption>
    </Screen>
  );
}
