import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { Screen, Card, Button, T, Row, toast } from '@/components/ui';
import { RulerPicker } from '@/components/RulerPicker';
import { BmiGauge } from '@/components/BmiGauge';
import { DotNumber } from '@/components/DotMatrix';
import { Icon } from '@/components/Icon';
import { useApp } from '@/store/useApp';
import { bmiAdult, isAdult } from '@/lib/nutrition';
import { dateKey } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { colors, fonts, space } from '@/theme/tokens';

const EXPLAIN: Record<string, string> = {
  'תת-משקל': 'התוצאה נמוכה מ-18.5. אם יש ירידה לא מתוכננת במשקל או עייפות – כדאי להתייעץ עם רופא/ה.',
  'טווח תקין': 'התוצאה בטווח 18.5–24.9, הטווח שמוגדר תקין למבוגרים.',
  'עודף משקל': 'התוצאה בטווח 25–29.9. אצל אנשים עם הרבה מסת שריר המדד עשוי להיות גבוה בלי עודף שומן.',
  'השמנה': 'התוצאה 30 ומעלה. מומלץ לשוחח עם רופא/ה או דיאטן/ית על התמונה המלאה – לא רק על המספר.',
};

/**
 * Dedicated adult BMI calculator (reached from the questionnaire, Profile › מחשבונים וכלים, and Settings › הנתונים והיעדים שלי).
 * Rulers with ticks + manual entry, explicit "חשב" step, visual scale, explanation and limits, optional save.
 * Under 18 the adult classification is never shown.
 */
export default function BmiScreen() {
  const profile = useApp((s) => s.profile);
  const updateProfile = useApp((s) => s.updateProfile);
  const upsertMeasurement = useApp((s) => s.upsertMeasurement);
  const measurements = useApp((s) => s.measurements);
  const reduce = useReducedMotion();
  const adult = isAdult(profile.age);
  const [h, setH] = useState(profile.heightCm ?? 170);
  const [w, setW] = useState(profile.weightKg ?? 70);
  const [shown, setShown] = useState<{ value: number; category: string } | null>(null);
  const [saved, setSaved] = useState(false);

  if (!adult) {
    return (
      <Screen title="מחשבון BMI">
        <Card>
          <Icon name="body" size={40} />
          <T.H style={{ marginTop: space.sm }}>המחשבון מיועד למבוגרים</T.H>
          <T.Body style={{ marginTop: space.sm }}>
            {profile.age == null
              ? 'כדי להשתמש במחשבון צריך לעדכן גיל בפרטים האישיים.'
              : 'מתחת לגיל 18 לא משתמשים בסיווג BMI של מבוגרים. הערכת גדילה בגילים האלה נעשית לפי עקומות גדילה ובליווי רופא/ה.'}
          </T.Body>
          {profile.age == null && <Button title="עדכון פרטים" onPress={() => router.push('/my-data')} style={{ marginTop: space.md }} />}
        </Card>
      </Screen>
    );
  }

  const calc = () => {
    const r = bmiAdult({ age: profile.age, heightCm: h, weightKg: w });
    if (!r) { toast('בדוק את הגובה והמשקל'); return; }
    haptic.success();
    setSaved(false);
    setShown(r);
  };
  const save = () => {
    const today = dateKey();
    const prev = measurements.find((m) => m.date === today);
    upsertMeasurement({ ...prev, date: today, weightKg: w, heightCm: h });
    updateProfile({ heightCm: h, weightKg: w });
    setSaved(true);
    haptic.success();
    toast('המדידה נשמרה. היעדים לא שונו.');
  };
  const last = [...measurements].reverse().find((m) => m.weightKg);

  return (
    <Screen title="מחשבון BMI" subtitle="מדד מסת גוף למבוגרים">
      <Card>
        <T.H>גובה</T.H>
        <RulerPicker min={120} max={230} step={1} value={h} onChange={(v) => { setH(v); setShown(null); }} unit="ס״מ" label="גובה" />
        <T.H style={{ marginTop: space.md }}>משקל</T.H>
        <RulerPicker min={30} max={250} step={0.5} decimals={1} value={w} onChange={(v) => { setW(v); setShown(null); }} unit="ק״ג" label="משקל" />
        {last && <T.Caption style={{ marginTop: space.sm }}>מדידה אחרונה: {last.weightKg} ק״ג · {last.date.split('-').reverse().join('/')}</T.Caption>}
      </Card>

      <Button title={shown ? 'חשב BMI מחדש' : 'חשב BMI'} icon="calc" onPress={calc} style={{ marginTop: space.md }} />

      {shown && (
        <Animated.View entering={reduce ? undefined : FadeIn.duration(400)}>
          <Card style={{ marginTop: space.md, gap: 12 }}>
            <View style={st.result} accessible accessibilityLabel={`BMI ${shown.value}, ${shown.category}`} accessibilityLiveRegion="polite">
              <DotNumber value={shown.value} dot={6} gap={2.4} />
              <View style={st.badge}><Text style={st.badgeText}>{shown.category}</Text></View>
            </View>
            <BmiGauge value={shown.value} />
            <T.Body>{EXPLAIN[shown.category]}</T.Body>
            <T.Caption>
              מגבלות: BMI לא מבחין בין שריר לשומן, ואינו מתאים להריון, לספורטאים עם מסת שריר גבוהה או לגיל השלישי. זה אומדן כללי ולא אבחנה רפואית. יעדי תזונה לא מחושבים מ-BMI בלבד – לשם כך יש מחשבוני BMR ו-TDEE.
            </T.Caption>
            <Row style={{ gap: 8, flexWrap: 'wrap' }}>
              <Button title={saved ? 'נשמר ✓' : 'שמירה'} label="שמירת המדידה" icon="check" onPress={save} disabled={saved} style={{ flex: 1 }} />
              <Button title="מחשבוני אנרגיה" variant="soft" onPress={() => router.push('/tools')} style={{ flex: 1 }} />
            </Row>
          </Card>
        </Animated.View>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  result: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: { paddingHorizontal: 14, minHeight: 36, borderRadius: 18, justifyContent: 'center', backgroundColor: 'rgba(245,121,37,0.16)', borderWidth: 1, borderColor: 'rgba(245,121,37,0.45)' },
  badgeText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.accent },
});
