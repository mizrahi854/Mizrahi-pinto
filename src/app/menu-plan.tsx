import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Section, Row, T, Card, Chip, Button, Field, ListItem, toast } from '@/components/ui';
import { Gate } from '@/components/Gate';
import { useApp } from '@/store/useApp';
import { RECIPES } from '@/data/recipes';
import { parseMenuText, buildMenu, type MenuMeal } from '@/lib/menuPlan';
import { addDays, dateKey, parseKey, DAY_LONG } from '@/lib/dates';
import { space } from '@/theme/tokens';

const MEAL_LABEL: Record<MenuMeal, string> = { breakfast: 'בוקר', lunch: 'צהריים', dinner: 'ערב', snack: 'ביניים' };
type Draft = { day: number; meal: MenuMeal; time: string | null; text: string };

/** Nutrition plan: paste/enter an existing menu (reviewed before saving) or build one from preferences. */
function MenuPlanScreen() {
  const profile = useApp((s) => s.profile);
  const upsert = useApp((s) => s.upsertPlannedMeal);
  const [tab, setTab] = useState<'paste' | 'build' | 'doc'>('paste');
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<Draft[]>([]);
  const [weeks, setWeeks] = useState(4);
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [meals, setMeals] = useState<MenuMeal[]>(['breakfast', 'lunch', 'dinner']);
  const [dislikes, setDislikes] = useState('');
  const [maxMin, setMaxMin] = useState<number | null>(null);
  const minor = profile.age != null && profile.age < 18;

  const analyze = () => {
    const r = parseMenuText(text);
    if (!r.length) return toast('לא זוהו ארוחות. אפשר לכתוב: יום, ואז ״בוקר: …״');
    setDraft(r);
  };
  const build = () => {
    const b = buildMenu(RECIPES, { days, meals, foodPrefs: profile.foodPrefs, allergies: profile.allergies, dislikes: dislikes.split(/[,،]/).map((x) => x.trim()).filter(Boolean), maxMinutes: maxMin });
    if (!b.length) return toast('לא נמצאו מתכונים שמתאימים להעדפות. אפשר להרחיב את הבחירה');
    setDraft(b.map((x) => ({ day: x.day, meal: x.meal, time: null, text: x.title })));
  };
  const save = () => {
    const today = dateKey();
    let n = 0;
    for (let i = 0; i < weeks * 7; i++) {
      const date = addDays(today, i);
      const wd = parseKey(date).getDay();
      for (const m of draft.filter((x) => x.day === wd)) {
        const exists = useApp.getState().plannedMeals.some((x) => x.date === date && x.meal === m.meal && x.title === m.text);
        if (exists) continue;
        upsert({ date, meal: m.meal, title: m.text, items: [], note: m.time ? `שעה ${m.time}` : undefined, source: 'manual' });
        n++;
      }
    }
    toast(`נשמרו ${n} ארוחות מתוכננות`);
    router.replace('/(tabs)/plan');
  };

  return (
    <Screen title="תוכנית תזונה" footer={draft.length ? <Button title={`שמור תוכנית (${draft.length} ארוחות בשבוע)`} onPress={save} /> : undefined}>
      <Row>
        <Chip label="הדבקת טקסט" active={tab === 'paste'} onPress={() => { setTab('paste'); setDraft([]); }} />
        <Chip label="בנה לי תוכנית" active={tab === 'build'} onPress={() => { setTab('build'); setDraft([]); }} />
        <Chip label="מסמך / תמונה" active={tab === 'doc'} onPress={() => { setTab('doc'); setDraft([]); }} />
      </Row>

      {tab === 'paste' && !draft.length && (
        <View style={{ marginTop: space.md, gap: 8 }}>
          <T.Muted>הדבק או הקלד את התפריט שקיבלת: שורת יום (ראשון, שני…), ואחריה שורות כמו ״בוקר: 2 ביצים, לחם״. בלי שורת יום – התפריט חל על כל הימים. לפני השמירה תוכל לבדוק ולערוך.</T.Muted>
          <Field label="התפריט" value={text} onChangeText={setText} multiline style={{ minHeight: 180, textAlignVertical: 'top' }} placeholder={'ראשון\nבוקר: 2 ביצים, פרוסת לחם 08:00\nצהריים: חזה עוף ואורז'} />
          <Button title="נתח לבדיקה" disabled={text.trim().length < 3} onPress={analyze} />
        </View>
      )}

      {tab === 'build' && !draft.length && (
        <View style={{ marginTop: space.md, gap: 10 }}>
          <T.Muted>{minor ? 'תפריט מגוון ומאוזן, ארוחות מסודרות והרגלים בריאים – בלי הגבלות קלוריות.' : 'התפריט נבנה ממתכונים שמתאימים להעדפות ולאלרגיות שהגדרת, וניתן לעריכה מלאה.'}</T.Muted>
          <T.H>ימים</T.H>
          <Row style={{ flexWrap: 'wrap' }}>{DAY_LONG.map((d, i) => <Chip key={d} label={d} active={days.includes(i)} onPress={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])} />)}</Row>
          <T.H>ארוחות</T.H>
          <Row style={{ flexWrap: 'wrap' }}>{(Object.keys(MEAL_LABEL) as MenuMeal[]).map((m) => <Chip key={m} label={MEAL_LABEL[m]} active={meals.includes(m)} onPress={() => setMeals(meals.includes(m) ? meals.filter((x) => x !== m) : [...meals, m])} />)}</Row>
          <T.H>זמן הכנה מרבי</T.H>
          <Row>{[null, 10, 20, 30].map((v) => <Chip key={String(v)} label={v ? `עד ${v} דק׳` : 'ללא הגבלה'} active={maxMin === v} onPress={() => setMaxMin(v)} />)}</Row>
          <Field label="מאכלים שלא אוהבים (מופרדים בפסיק)" value={dislikes} onChangeText={setDislikes} />
          <T.Caption>העדפות: {profile.foodPrefs.join(', ') || 'ללא'} · אלרגיות: {profile.allergies.join(', ') || 'ללא'} (נלקחו מהשאלון)</T.Caption>
          <Button title="בנה תוכנית לבדיקה" disabled={!days.length || !meals.length} onPress={build} />
        </View>
      )}

      {tab === 'doc' && (
        <Card style={{ marginTop: space.md, gap: 8 }}>
          <T.H>העלאת PDF או תמונה של תפריט</T.H>
          <T.Muted>פענוח מסמכים ותמונות דורש שירות OCR/AI שעדיין לא מחובר, ולכן לא מוצג פענוח. עד לחיבור אפשר להעתיק את הטקסט מהמסמך ולהדביק אותו בלשונית ״הדבקת טקסט״.</T.Muted>
          <Button title="להדבקת טקסט" variant="soft" onPress={() => setTab('paste')} />
        </Card>
      )}

      {draft.length > 0 && (
        <Section title="בדיקה ועריכה לפני שמירה" style={{ marginTop: space.md }}>
          <Row style={{ flexWrap: 'wrap' }}>{[1, 2, 4, 8].map((w) => <Chip key={w} label={`${w} שבועות`} active={weeks === w} onPress={() => setWeeks(w)} />)}</Row>
          {draft.map((d, i) => (
            <View key={`${d.day}-${d.meal}-${i}`} style={{ marginTop: 8 }}>
              <T.Caption>{DAY_LONG[d.day]} · {MEAL_LABEL[d.meal]}{d.time ? ` · ${d.time}` : ''}</T.Caption>
              <Row>
                <View style={{ flex: 1 }}><Field label="" value={d.text} onChangeText={(t) => setDraft(draft.map((x, k) => (k === i ? { ...x, text: t } : x)))} accessibilityLabel="תיאור הארוחה" /></View>
                <Chip label="הסר" onPress={() => setDraft(draft.filter((_, k) => k !== i))} />
              </Row>
            </View>
          ))}
          <Button title="חזרה" variant="ghost" onPress={() => setDraft([])} style={{ marginTop: space.md }} />
        </Section>
      )}
      <ListItem icon="bowl" title="ערוך ארוחה בודדת" subtitle="תכנון ארוחה מהמאגר עם ערכים תזונתיים" onPress={() => router.push('/plan-meal')} />
    </Screen>
  );
}
export default function MenuPlan() {
  return (
    <Gate feature="nutritionPlan">
      <MenuPlanScreen />
    </Gate>
  );
}
