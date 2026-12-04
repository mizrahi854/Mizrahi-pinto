import React, { useEffect, useState } from 'react';
import { View, Text, Platform } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, Row, T, Button, Chip, Sheet, Field, IconButton, Tap, Badge, toast, Section } from '@/components/ui';
import { Icon, IconName } from '@/components/Icon';
import { TimeWheel } from '@/components/WheelPicker';
import { DotMatrix } from '@/components/DotMatrix';
import { DarkSwitch } from '@/components/glass';
import { useApp } from '@/store/useApp';
import type { Reminder, ReminderType } from '@/data/types';
import { getPermission, requestPermission, scheduleReminder, cancelReminder, PermState, notificationsSupported } from '@/lib/notifications';
import { DAY_SHORT, uid } from '@/lib/dates';
import { colors, fonts, radius, space, type } from '@/theme/tokens';
import { Gate } from '@/components/Gate';

const TYPES: { t: ReminderType; l: string; icon: IconName; title: string; time: string; days: number[] }[] = [
  { t: 'workout', l: 'אימון הבא', icon: 'dumbbell', title: 'תזכורת לאימון', time: '05:00', days: [0, 2, 4] },
  { t: 'daily', l: 'יומית', icon: 'bell', title: 'תזכורת יומית', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6] },
  { t: 'did_train', l: 'התאמנת היום?', icon: 'check', title: 'התאמנת היום?', time: '20:30', days: [0, 1, 2, 3, 4] },
  { t: 'meal', l: 'תיעוד ארוחות', icon: 'bowl', title: 'תיעוד ארוחות', time: '13:30', days: [0, 1, 2, 3, 4, 5, 6] },
  { t: 'plan_week', l: 'תכנון שבוע', icon: 'calendar', title: 'תכנון השבוע', time: '20:00', days: [6] },
  { t: 'shabbat_prep', l: 'הכנה לשבת', icon: 'star', title: 'הכנת תוכנית שישי-שבת', time: '18:00', days: [4] },
  { t: 'restaurant', l: 'מסעדה', icon: 'food', title: 'יציאה למסעדה', time: '18:30', days: [4] },
  { t: 'alarm', l: 'השכמה', icon: 'alarm', title: 'השכמה', time: '05:00', days: [0, 1, 2, 3, 4] },
  { t: 'breakfast', l: 'ארוחת בוקר', icon: 'bowl', title: 'ארוחת בוקר', time: '08:00', days: [0, 1, 2, 3, 4, 5, 6] },
  { t: 'lunch', l: 'ארוחת צהריים', icon: 'bowl', title: 'ארוחת צהריים', time: '13:00', days: [0, 1, 2, 3, 4, 5, 6] },
  { t: 'dinner', l: 'ארוחת ערב', icon: 'bowl', title: 'ארוחת ערב', time: '19:30', days: [0, 1, 2, 3, 4, 5, 6] },
  { t: 'meal_prep', l: 'הכנת אוכל', icon: 'cloche', title: 'הכנת אוכל מראש', time: '17:00', days: [5] },
  { t: 'water', l: 'שתיית מים', icon: 'drop', title: 'שתיית מים', time: '11:00', days: [0, 1, 2, 3, 4, 5, 6] },
  { t: 'shopping', l: 'קניות', icon: 'cart', title: 'קניות', time: '10:00', days: [4] },
  { t: 'custom', l: 'אישית', icon: 'star', title: 'תזכורת אישית', time: '09:00', days: [0, 1, 2, 3, 4, 5, 6] },
];
const LEGACY: Partial<Record<ReminderType, IconName>> = { water: 'drop', sleep: 'moon', recovery: 'body' };
const SOUNDS = [['default', 'ברירת מחדל'], ['soft', 'עדין'], ['none', 'ללא צליל']] as const;

const inQuiet = (t: string, a: string, b: string) => (a <= b ? t >= a && t < b : t >= a || t < b);

/** Reminders & alarm: next workout, daily, "did you train?", week planning, Shabbat prep, restaurant, meals. */
function AlarmScreen() {
  const reminders = useApp((s) => s.reminders);
  const upsert = useApp((s) => s.upsertReminder);
  const del = useApp((s) => s.deleteReminder);
  const settings = useApp((s) => s.settings);
  const updateSettings = useApp((s) => s.updateSettings);
  const [perm, setPerm] = useState<PermState>('undetermined');
  const shabbat = useApp((s) => s.shabbat);
  const updateShabbat = useApp((s) => s.updateShabbat);
  const p = useLocalSearchParams<{ new?: string }>();
  const [edit, setEdit] = useState<Reminder | null>(() => (p.new === '1' ? { id: uid(), type: 'workout', title: 'תזכורת לאימון', time: '05:00', days: [0, 2, 4], enabled: true, sound: 'default' } : null));
  useEffect(() => { getPermission().then(setPerm); }, []);
  const web = Platform.OS === 'web';
  const morning = [...reminders].filter((r) => r.type === 'alarm' || r.type === 'daily' || r.time < '09:00').sort((x, y) => x.time.localeCompare(y.time))[0];
  const opts = { muted: settings.muted, muteShabbat: shabbat.muteDuringShabbat };

  const save = async (r: Reminder) => {
    if (r.enabled && perm !== 'granted' && notificationsSupported) {
      const p = await requestPermission();
      setPerm(p);
      if (p !== 'granted') {
        upsert({ ...r, enabled: false, notificationIds: [] });
        toast('ללא הרשאת התראות התזכורת נשמרה כבויה');
        return;
      }
    }
    if (r.type !== 'alarm' && settings.quietEnabled && inQuiet(r.time, settings.quietStart, settings.quietEnd)) toast('שימו לב: השעה בתוך השעות השקטות');
    const ids = await scheduleReminder(r, opts).catch(() => []);
    upsert({ ...r, notificationIds: ids });
    setEdit(null);
    toast(!r.enabled ? 'נשמר' : settings.muted ? 'נשמר – ההתראות מושתקות כרגע' : notificationsSupported ? 'התזכורת תוזמנה' : 'נשמר. בגרסת האתר התזכורת תופיע בתוך האפליקציה בלבד');
  };

  return (
    <Screen title="תזכורות ושעון מעורר" right={<IconButton icon="plus" label="תזכורת חדשה" active size={44} onPress={() => setEdit({ id: uid(), type: 'workout', title: 'תזכורת לאימון', time: '05:00', days: [0, 2, 4], enabled: true, sound: 'default' })} />}>
      <View style={{ alignItems: 'center', paddingVertical: space.lg, gap: 8 }} accessible accessibilityLabel={morning ? `תזכורת הבוקר ב-${morning.time}` : 'אין תזכורת בוקר'}>
        <DotMatrix text={morning?.time ?? '05:00'} dot={7} gap={3} color={morning?.enabled ? colors.text : colors.text3} />
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.text2 }}>{morning ? `${morning.title} · ${morning.days.length === 7 ? 'כל יום' : morning.days.map((d) => DAY_SHORT[d]).join(' ')}` : 'תזכורת בוקר – למשל 05:00 לפני אימון'}</Text>
        {!morning && <Button title="הגדרת תזכורת בוקר 05:00" variant="soft" onPress={() => setEdit({ id: uid(), type: 'alarm', title: 'השכמה', time: '05:00', days: [0, 1, 2, 3, 4], enabled: true, sound: 'default' })} />}
      </View>
      {web && (
        <Card style={{ gap: 6, marginBottom: space.md, borderColor: colors.borderStrong }}>
          <Row><Icon name="flag" /><T.H>מגבלות בגרסת האתר באייפון</T.H></Row>
          <T.Muted>התזכורות נשלחות מהשרת כהתראה רגילה של המערכת – גם כשהאפליקציה סגורה – בחשבון מחובר, אחרי הוספה למסך הבית ואישור התראות (iOS 16.4 ומעלה). זו לא שעון מעורר: אין צלצול מתמשך, והמערכת עשויה לעכב התראה בכמה דקות. בנוסף התזכורות מופיעות במרכז ההתראות.</T.Muted>
          <T.Muted>להשכמה אמינה (למשל 05:00 בבוקר) כדאי להגדיר גם שעון מעורר באפליקציית השעון של האייפון.</T.Muted>
        </Card>
      )}
      <Card style={{ gap: 4, marginBottom: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}><T.Body style={{ flex: 1 }}>השתקת כל ההתראות</T.Body><DarkSwitch value={settings.muted} onChange={(v) => { updateSettings({ muted: v }); toast(v ? 'כל ההתראות הושתקו' : 'ההתראות הופעלו מחדש'); reminders.forEach((r) => scheduleReminder(r, { ...opts, muted: v }).then((ids) => upsert({ ...r, notificationIds: ids })).catch(() => {})); }} label="השתקת כל ההתראות" /></Row>
        <Row style={{ justifyContent: 'space-between' }}><T.Body style={{ flex: 1 }}>ללא התראות בשבת</T.Body><DarkSwitch value={shabbat.muteDuringShabbat} onChange={(v) => updateShabbat({ muteDuringShabbat: v })} label="ללא התראות בשבת" /></Row>
        <T.Caption>שבת: משישי 16:00 ועד מוצאי שבת (בקירוב).</T.Caption>
      </Card>
      <Card style={{ gap: 6, marginBottom: space.md }}>
        <Row><Icon name="bell" /><T.Body style={{ flex: 1 }}>סטטוס התראות</T.Body>
          <Badge text={{ granted: 'מאושר', denied: 'נדחה', undetermined: 'טרם אושר', unsupported: 'לא זמין כאן' }[perm]} tone={perm === 'granted' ? 'accent' : 'warn'} />
        </Row>
        {perm === 'undetermined' && <Button title="אישור התראות" variant="soft" onPress={async () => setPerm(await requestPermission())} />}
        {perm === 'denied' && <T.Muted>ההרשאה נדחתה. ניתן להפעיל בהגדרות האייפון ← MIZRAHI FITNESS ← עדכונים.</T.Muted>}
        {!web && <T.Caption>חשוב לדעת: באייפון, אפליקציה רגילה שולחת התראה מקומית ולא שעון מעורר מערכתי. במצב שקט / ריכוז ייתכן שלא יושמע צליל. לשעון מעורר אמין השתמשו גם בשעון של iOS.</T.Caption>}
      </Card>

      {reminders.length === 0 && <T.Muted style={{ textAlign: 'center', marginVertical: space.lg }}>אין תזכורות עדיין. לחץ + כדי ליצור.</T.Muted>}
      {reminders.map((r) => {
        const meta = TYPES.find((x) => x.t === r.type) ?? { icon: LEGACY[r.type] ?? 'bell' };
        return (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.glass, borderWidth: 1, borderColor: r.enabled ? colors.borderStrong : colors.border, marginBottom: 8 }}>
            <Tap style={{ flex: 1 }} onPress={() => setEdit(r)} label={`${r.title} ${r.time}`}>
              <Row>
                <Icon name={meta.icon} size={24} color={r.enabled ? colors.accent : colors.text3} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.semibold, fontSize: 30, color: r.enabled ? colors.text : colors.text3, fontVariant: ['tabular-nums'] }}>{r.time}</Text>
                  <T.Muted>{r.title} · {r.days.length === 7 ? 'כל יום' : r.days.map((d) => DAY_SHORT[d]).join(' ')}</T.Muted>
                </View>
              </Row>
            </Tap>
            <DarkSwitch value={r.enabled} onChange={(v) => save({ ...r, enabled: v })} label={`הפעלת ${r.title}`} />
          </View>
        );
      })}

      <Section title="שעות שקטות">
        <Card style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>הפעלה</T.Body><DarkSwitch value={settings.quietEnabled} onChange={(v) => updateSettings({ quietEnabled: v })} label="שעות שקטות" /></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Muted>מ-</T.Muted><Row>{['21:00', '22:00', '23:00'].map((t) => <Chip key={t} label={t} active={settings.quietStart === t} onPress={() => updateSettings({ quietStart: t })} />)}</Row></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Muted>עד</T.Muted><Row>{['06:00', '07:00', '08:00'].map((t) => <Chip key={t} label={t} active={settings.quietEnd === t} onPress={() => updateSettings({ quietEnd: t })} />)}</Row></Row>
          <T.Caption>תזכורות (מלבד השכמה) לא מומלצות בשעות אלה. אזור הזמן נקבע לפי המכשיר.</T.Caption>
        </Card>
      </Section>

      <Sheet visible={!!edit} onClose={() => setEdit(null)} title="עריכת תזכורת" scroll>
        {edit && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: space.md }}>
              {TYPES.map((x) => <Chip key={x.t} label={x.l} icon={x.icon} active={edit.type === x.t} onPress={() => setEdit({ ...edit, type: x.t, title: x.title, time: x.time, days: x.days })} />)}
            </View>
            <TimeWheel time={edit.time} onChange={(time) => setEdit({ ...edit, time })} />
            <Row style={{ justifyContent: 'center', marginVertical: space.md, gap: 4 }}>
              {DAY_SHORT.map((d, i) => (
                <Tap key={d} onPress={() => setEdit({ ...edit, days: edit.days.includes(i) ? edit.days.filter((x) => x !== i) : [...edit.days, i].sort() })} label={d} role="checkbox">
                  <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: edit.days.includes(i) ? colors.accent : colors.glass, borderWidth: 1, borderColor: colors.border }}>
                    <Text style={[type.label, { color: edit.days.includes(i) ? colors.textOnAccent : colors.text }]}>{d}</Text>
                  </View>
                </Tap>
              ))}
            </Row>
            <Field label="שם ההתראה" value={edit.title} onChangeText={(title) => setEdit({ ...edit, title })} />
            <Row style={{ marginBottom: space.md }}>{SOUNDS.map(([k, l]) => <Chip key={k} label={l} active={edit.sound === k} onPress={() => setEdit({ ...edit, sound: k })} />)}</Row>
            <Row>
              <Button style={{ flex: 1 }} title="שמירה" disabled={!edit.days.length} onPress={() => save({ ...edit, enabled: true })} />
              {reminders.some((x) => x.id === edit.id) && <Button style={{ flex: 1 }} title="מחיקה" variant="danger" onPress={async () => { await cancelReminder(edit); del(edit.id); setEdit(null); }} />}
            </Row>
          </>
        )}
      </Sheet>
    </Screen>
  );
}

export default function Alarm() {
  return (
    <Gate feature="reminders">
      <AlarmScreen />
    </Gate>
  );
}
