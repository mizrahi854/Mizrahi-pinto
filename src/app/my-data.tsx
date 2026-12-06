import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Section, ListItem, Row, T, Card, Chip, Button, Sheet, Field, toast, Badge } from '@/components/ui';
import { useApp, tracksCalories } from '@/store/useApp';
import { useCan } from '@/components/Gate';
import { ACTIVITY_FACTORS, bmiAdult, estimateMaintenance, defaultMacros, isAdult } from '@/lib/nutrition';
import { dateKey } from '@/lib/dates';
import type { Profile } from '@/data/types';
import { haptic } from '@/lib/haptics';
import { progressFor } from '@/lib/progress';
import { space } from '@/theme/tokens';

const num = (v: string, min: number, max: number) => { const n = Number(v); return v !== '' && isFinite(n) && n >= min && n <= max ? n : null; };

/**
 * "הנתונים והיעדים שלי": change one value without redoing the questionnaire. BMI is always computed from the current
 * height/weight (never stored). Targets only change when the user confirms, and apply from today onwards.
 */
export default function MyData() {
  const profile = useApp((s) => s.profile);
  const { updateProfile, setTargets, upsertMeasurement } = useApp();
  const measurements = useApp((s) => s.measurements);
  const workouts = useApp((s) => s.workouts);
  const entries = useApp((s) => s.entries);
  const challenges = useApp((s) => s.challenges);
  const [range, setRange] = useState(30);
  const prog = progressFor(range, dateKey(), workouts, entries, challenges);
  const calcOk = useCan('advancedCalc');
  const adult = isAdult(profile.age);
  const calories = tracksCalories(profile);

  const [age, setAge] = useState(profile.age?.toString() ?? '');
  const [h, setH] = useState(profile.heightCm?.toString() ?? '');
  const [w, setW] = useState(profile.weightKg?.toString() ?? '');
  const [act, setAct] = useState<Profile['activity']>(profile.activity);
  const [sex, setSex] = useState<Profile['sex']>(profile.sex);
  const [ask, setAsk] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);

  const live = { age: num(age, 10, 100), heightCm: num(h, 100, 230), weightKg: num(w, 25, 300), sex, activity: act };
  const bmi = bmiAdult(live);
  const est = estimateMaintenance(live);

  const saveMetrics = () => {
    const changed = live.age !== profile.age || live.heightCm !== profile.heightCm || live.weightKg !== profile.weightKg || act !== profile.activity || sex !== profile.sex;
    updateProfile({ age: live.age, heightCm: live.heightCm, weightKg: live.weightKg, activity: act, sex });
    // keep the previous measurement; add the new one with today's date (adults only get a weight history)
    if (live.weightKg != null && adult) {
      const today = dateKey();
      const cur = measurements.find((m) => m.date === today);
      upsertMeasurement({ ...cur, date: today, weightKg: live.weightKg, heightCm: live.heightCm ?? cur?.heightCm });
    }
    haptic.success();
    toast('המדדים עודכנו');
    if (changed) setAsk(true);
  };

  return (
    <Screen title="הנתונים והיעדים שלי">
      <Section title="מדדים" style={{ marginTop: 0 }}>
        <Card style={{ gap: 12 }}>
          <Row gap={8}>
            <View style={{ flex: 1 }}><Field label="גיל" value={age} onChangeText={(t) => setAge(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} /></View>
            <View style={{ flex: 1 }}><Field label="גובה (ס״מ)" value={h} onChangeText={(t) => setH(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} /></View>
            <View style={{ flex: 1 }}><Field label="משקל (ק״ג)" value={w} onChangeText={(t) => setW(t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" maxLength={5} /></View>
          </Row>
          <Row>
            <Chip label="גבר" active={sex === 'male'} onPress={() => setSex('male')} />
            <Chip label="אישה" active={sex === 'female'} onPress={() => setSex('female')} />
          </Row>
          <T.Muted>רמת פעילות</T.Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(Object.keys(ACTIVITY_FACTORS) as Profile['activity'][]).map((k) => <Chip key={k} label={ACTIVITY_FACTORS[k].label} active={act === k} onPress={() => setAct(k)} />)}
          </View>
          <Button title="עדכן מדדים" onPress={saveMetrics} />
        </Card>
      </Section>

      {adult ? (
        <Section title="חישובים (הערכה)">
          <Card style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}><T.Body>BMI</T.Body><T.Body>{bmi ? `${bmi.value} · ${bmi.category}` : '—'}</T.Body></Row>
            <Row style={{ justifyContent: 'space-between' }}><T.Body>BMR</T.Body><T.Body>{est ? `${est.bmr.toLocaleString()} קק״ל` : '—'}</T.Body></Row>
            <Row style={{ justifyContent: 'space-between' }}><T.Body>TDEE</T.Body><T.Body>{est ? `~${est.mid.toLocaleString()} קק״ל` : '—'}</T.Body></Row>
            {profile.goalWeightKg != null && <Row style={{ justifyContent: 'space-between' }}><T.Body>משקל יעד</T.Body><T.Body>{profile.goalWeightKg} ק״ג{profile.goalMonths ? ` · ${profile.goalMonths === 12 ? 'שנה' : profile.goalMonths === 1 ? 'חודש' : `${profile.goalMonths} חודשים`}` : ''}</T.Body></Row>}
            <T.Caption>BMI מחושב תמיד מהגובה והמשקל העדכניים – לא מוזן ידנית. אלה הערכות בלבד ואינן אבחנה רפואית; BMI לבדו אינו קובע מצב בריאותי.</T.Caption>
          </Card>
          <Button title="חשב BMI מחדש" icon="calc" onPress={() => router.push('/bmi')} style={{ marginTop: space.sm }} />
          <ListItem icon="flame" title="מחשבוני אנרגיה (BMR · TDEE)" subtitle={calcOk ? 'הערכת צריכת אנרגיה עם הסברים' : 'מחשבונים מתקדמים – Premium'} right={calcOk ? undefined : <Badge text="Premium" />} onPress={() => router.push(calcOk ? '/tools' : '/premium')} />
        </Section>
      ) : (
        <T.Caption style={{ marginTop: space.md }}>מתחת לגיל 18 לא מוצגים BMI של מבוגרים וחישובי הגבלה קלורית. ההתמקדות היא בארוחות מאוזנות, פעילות והתמדה.</T.Caption>
      )}

      {calories && (
        <Section title="יעדים תזונתיים">
          <Card style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}><T.Body>קלוריות</T.Body><T.Body>{profile.calorieTarget ? `${profile.calorieTarget.toLocaleString()} קק״ל` : 'לא הוגדר'}</T.Body></Row>
            <Row style={{ justifyContent: 'space-between' }}><T.Body>חלבון / פחמימות / שומן</T.Body><T.Body>{[profile.proteinTarget, profile.carbsTarget, profile.fatTarget].map((x) => x ?? '—').join(' / ')}</T.Body></Row>
            <Row style={{ justifyContent: 'space-between' }}><T.Body>סיבים</T.Body><T.Body>{profile.fiberTarget != null ? `${profile.fiberTarget} ג׳` : 'לא הוגדר'}</T.Body></Row>
            <T.Caption>שינוי יעד חל מהיום והלאה ואינו משנה את הימים הקודמים. היעדים לא משתנים אוטומטית.</T.Caption>
          </Card>
          <Button title="שנה יעדים תזונתיים" variant="soft" onPress={() => setTargetsOpen(true)} style={{ marginTop: space.sm }} />
        </Section>
      )}

      <Section title="התקדמות (ללא קשר למשקל)">
        <Row style={{ flexWrap: 'wrap' }}>
          {([[7, 'שבוע'], [30, 'חודש'], [90, '3 חודשים'], [180, 'חצי שנה'], [365, 'שנה']] as [number, string][]).map(([k, l]) => <Chip key={k} label={l} active={range === k} onPress={() => setRange(k)} />)}
        </Row>
        <Card style={{ gap: 6, marginTop: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>אימונים שהושלמו</T.Body><T.Body>{prog.workoutsDone}{prog.workoutsPlanned ? ` מתוך ${prog.workoutsPlanned}` : ''}</T.Body></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>התמדה בתוכנית</T.Body><T.Body>{prog.consistency != null ? `${prog.consistency}%` : '—'}</T.Body></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>שעות פעילות</T.Body><T.Body>{prog.activeHours}</T.Body></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>ימי מנוחה</T.Body><T.Body>{prog.restDays}</T.Body></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>ימים עם תיעוד תזונה</T.Body><T.Body>{prog.daysLogged}</T.Body></Row>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>משימות אישיות שהושלמו</T.Body><T.Body>{prog.tasksTotal ? `${prog.tasksDone} / ${prog.tasksTotal}` : '—'}</T.Body></Row>
          <T.Caption>המדדים משקפים עקביות בלבד – אין ניקוד על אכילה מועטה או על שינוי משקל.</T.Caption>
        </Card>
      </Section>

      <Section title="תוכניות והגדרות">
        <ListItem icon="weight" title="היסטוריית מדידות" subtitle="שבוע, חודש, 3 חודשים, חצי שנה, שנה" onPress={() => router.push('/measurements')} />
        <ListItem icon="dumbbell" title="תוכנית אימונים" onPress={() => router.push('/programs')} />
        <ListItem icon="calendar" title="התוכנית האישית" onPress={() => router.push('/(tabs)/plan')} />
        <ListItem icon="user" title="שאלון ההתאמה האישית" subtitle="עריכה מלאה – לא חובה" onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })} />
        <ListItem icon="bell" title="העדפות התראות" onPress={() => router.push('/notif-settings')} />
      </Section>

      <TargetsSheet visible={targetsOpen} onClose={() => setTargetsOpen(false)} suggestion={est ? { kcal: est.mid, ...defaultMacros(est.mid, live.weightKg) } : null} onSave={(t) => { setTargets({ targetMode: t.kcal ? 'professional' : 'none', calorieTarget: t.kcal, proteinTarget: t.p, carbsTarget: t.c, fatTarget: t.f }); updateProfile({ fiberTarget: t.fiber, waterTargetMl: t.water ?? profile.waterTargetMl }); setTargetsOpen(false); toast('היעדים עודכנו מהיום והלאה'); }} />

      <Sheet visible={ask} onClose={() => setAsk(false)} title="הנתונים שלך השתנו">
        <T.Body style={{ textAlign: 'center' }}>רוצה לבדוק מחדש את התוכנית האישית שלך? שום יעד לא ישתנה בלי אישור שלך.</T.Body>
        <View style={{ gap: 8, marginTop: space.md }}>
          <Button title="שמור את התוכנית הקיימת" variant="ghost" onPress={() => setAsk(false)} />
          {calories && <Button title="ערוך יעדים" variant="soft" onPress={() => { setAsk(false); setTargetsOpen(true); }} />}
          {adult && <Button title="חשב הערכות מעודכנות" variant="soft" onPress={() => { setAsk(false); router.push(calcOk ? '/tools' : '/premium'); }} />}
          <Button title="עדכן ימי אימון" variant="soft" onPress={() => { setAsk(false); router.push('/programs'); }} />
          <Button title="שנה שעות תזכורות" variant="soft" onPress={() => { setAsk(false); router.push('/notif-settings'); }} />
          <Button title="בנה תוכנית שבועית חדשה" variant="soft" onPress={() => { setAsk(false); router.push('/(tabs)/plan'); }} />
        </View>
      </Sheet>
    </Screen>
  );
}

function TargetsSheet({ visible, onClose, onSave, suggestion }: { visible: boolean; onClose: () => void; onSave: (t: { kcal: number | null; p: number | null; c: number | null; f: number | null; fiber: number | null; water: number | null }) => void; suggestion: { kcal: number; protein: number; carbs: number; fat: number } | null }) {
  const profile = useApp((s) => s.profile);
  const [v, setV] = useState({ kcal: profile.calorieTarget?.toString() ?? '', p: profile.proteinTarget?.toString() ?? '', c: profile.carbsTarget?.toString() ?? '', f: profile.fatTarget?.toString() ?? '', fiber: profile.fiberTarget?.toString() ?? '', water: String(profile.waterTargetMl) });
  const set = (k: keyof typeof v) => (t: string) => setV((x) => ({ ...x, [k]: t.replace(/[^\d]/g, '') }));
  const n = (s: string, max: number) => (s === '' ? null : Math.min(max, Number(s)));
  return (
    <Sheet visible={visible} onClose={onClose} title="יעדים תזונתיים" scroll>
      <T.Caption style={{ textAlign: 'center' }}>אפשר להשאיר ריק ערכים שלא ידועים – לא ממציאים ערכים חסרים.</T.Caption>
      <Field label="קלוריות ביום" value={v.kcal} onChangeText={set('kcal')} keyboardType="number-pad" />
      <Row gap={8}>
        <View style={{ flex: 1 }}><Field label="חלבון (ג׳)" value={v.p} onChangeText={set('p')} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Field label="פחמימות (ג׳)" value={v.c} onChangeText={set('c')} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Field label="שומן (ג׳)" value={v.f} onChangeText={set('f')} keyboardType="number-pad" /></View>
      </Row>
      <Row gap={8}>
        <View style={{ flex: 1 }}><Field label="סיבים (ג׳)" value={v.fiber} onChangeText={set('fiber')} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Field label="שתייה (מ״ל)" value={v.water} onChangeText={set('water')} keyboardType="number-pad" /></View>
      </Row>
      {suggestion && <Button title={`מלא לפי הערכה (~${suggestion.kcal.toLocaleString()} קק״ל)`} variant="ghost" onPress={() => setV((x) => ({ ...x, kcal: String(suggestion.kcal), p: String(suggestion.protein), c: String(suggestion.carbs), f: String(suggestion.fat) }))} />}
      <Button title="שמור יעדים" onPress={() => onSave({ kcal: n(v.kcal, 9000), p: n(v.p, 600), c: n(v.c, 1200), f: n(v.f, 500), fiber: n(v.fiber, 150), water: n(v.water, 8000) })} style={{ marginTop: space.sm }} />
    </Sheet>
  );
}
