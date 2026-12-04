import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Section, Row, T, Card, Chip, Button, Field, toast } from '@/components/ui';
import { Gate } from '@/components/Gate';
import { useApp } from '@/store/useApp';
import { parseWorkoutText } from '@/lib/menuPlan';
import { DAY_LONG } from '@/lib/dates';
import type { WorkoutTemplate } from '@/data/types';
import { space } from '@/theme/tokens';

/** Enter an existing workout schedule as text (reviewed before saving). Not a sets/reps system – just a weekly schedule. */
function WorkoutImportScreen() {
  const setTemplate = useApp((s) => s.setTemplate);
  const applyTemplate = useApp((s) => s.applyTemplate);
  const time = useApp((s) => s.profile.trainingTime);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<WorkoutTemplate[]>([]);
  const analyze = () => { const r = parseWorkoutText(text, time || null); if (!r.length) return toast('לא זוהו ימים. אפשר לכתוב: ראשון — חזה ויד קדמית'); setDraft(r); };
  const save = () => { setTemplate(draft, true); applyTemplate(draft); toast('לוח האימונים נשמר ועודכן'); router.replace('/(tabs)/plan'); };
  return (
    <Screen title="תוכנית אימונים קיימת" footer={draft.length ? <Button title="שמור לוח אימונים" onPress={save} /> : undefined}>
      {!draft.length ? (
        <View style={{ gap: 8 }}>
          <T.Muted>הדבק או הקלד את לוח האימונים, שורה לכל יום. לדוגמה: ״ראשון — חזה ויד קדמית 05:00״, ״שלישי — מנוחה״.</T.Muted>
          <Field label="לוח אימונים" value={text} onChangeText={setText} multiline style={{ minHeight: 160, textAlignVertical: 'top' }} placeholder={'ראשון — חזה ויד קדמית\nשני — גב ויד אחורית\nשלישי — מנוחה\nרביעי — רגליים'} />
          <Button title="נתח לבדיקה" disabled={text.trim().length < 3} onPress={analyze} />
          <Card style={{ gap: 6, marginTop: space.md }}>
            <T.H>העלאת מסמך או תמונה</T.H>
            <T.Muted>פענוח PDF ותמונות דורש שירות OCR/AI שעדיין לא מחובר – לכן לא מוצג פענוח. אפשר להעתיק את הטקסט ולהדביק כאן.</T.Muted>
          </Card>
        </View>
      ) : (
        <Section title="בדיקה ועריכה לפני שמירה" style={{ marginTop: 0 }}>
          {draft.map((d, i) => (
            <View key={d.day} style={{ marginTop: 8 }}>
              <T.Caption>{DAY_LONG[d.day]}{d.time ? ` · ${d.time}` : ''}</T.Caption>
              <Row>
                <View style={{ flex: 1 }}><Field label="" value={d.name} onChangeText={(t) => setDraft(draft.map((x, k) => (k === i ? { ...x, name: t } : x)))} accessibilityLabel="שם האימון" /></View>
                <Chip label="הסר" onPress={() => setDraft(draft.filter((_, k) => k !== i))} />
              </Row>
            </View>
          ))}
          <Button title="חזרה" variant="ghost" onPress={() => setDraft([])} style={{ marginTop: space.md }} />
        </Section>
      )}
    </Screen>
  );
}
export default function WorkoutImport() {
  return (
    <Gate feature="workoutPlan">
      <WorkoutImportScreen />
    </Gate>
  );
}
