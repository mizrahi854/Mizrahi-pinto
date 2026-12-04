import React, { useState } from 'react';
import { goBack } from '@/lib/nav';
import { View, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Card, Row, T, Section, Button, Stepper, Chip, toast, Empty, Badge } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { nutrientsFor } from '@/lib/nutrition';
import { useApp } from '@/store/useApp';
import { useMeals } from '@/store/selectors';
import { recipeById } from '@/data/recipes';
import { foodById, recipeNutrients, shoppingItemsFor } from '@/lib/recipes';
import { dateKey } from '@/lib/dates';
import { isMinor, fmt } from '@/lib/nutrition';
import { colors, fonts, space, type } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';
import { Gate } from '@/components/Gate';

/** 33 Recipe details */
function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const r = recipeById(id ?? '');
  const addEntry = useApp((s) => s.addEntry);
  const addShopping = useApp((s) => s.addShopping);
  const plan = useApp((s) => s.upsertPlannedMeal);
  const adult = useApp((s) => !isMinor(s.profile.age));
  const meals = useMeals();
  const [servings, setServings] = useState(1);
  const [meal, setMeal] = useState<string>(r?.meal ?? 'lunch');
  if (!r) return <Screen title="מתכון"><Empty title="המתכון לא נמצא" /></Screen>;
  const n = recipeNutrients(r);
  const f = servings / r.servings;

  return (
    <Screen title={r.name} footer={<Button title="אכלתי – הוספה ליומן" icon="plus" onPress={() => {
      addEntry({ date: dateKey(), meal, name: r.name, amount: servings, unitLabel: 'מנה', grams: null, nutrients: { kcal: n.partial.kcal ? null : Math.round(n.kcal * f), protein: n.partial.protein ? null : +(n.protein * f).toFixed(1), carbs: n.partial.carbs ? null : +(n.carbs * f).toFixed(1), fat: n.partial.fat ? null : +(n.fat * f).toFixed(1), fiber: n.partial.fiber ? null : +(n.fiber * f).toFixed(1) } });
      haptic.success(); toast('נוסף ליומן'); goBack();
    }} />}>
      <View style={{ height: 160, borderRadius: 28, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="bowl" size={64} />
      </View>
      <Row style={{ marginTop: space.md, flexWrap: 'wrap' }}>
        <Badge text={`${r.minutes} דק׳`} /><Badge text={`${r.servings} מנות`} />{r.tags.map((t) => <Badge key={t} text={t} tone="muted" />)}
      </Row>
      {adult && (
        <Card style={{ marginTop: space.md }}>
          <T.Muted>למנה אחת</T.Muted>
          <Row style={{ justifyContent: 'space-around', marginTop: 6 }}>
            <V l="קק״ל" v={Math.round(n.kcal / r.servings)} /><V l="חלבון" v={+(n.protein / r.servings).toFixed(1)} /><V l="פחמ׳" v={+(n.carbs / r.servings).toFixed(1)} /><V l="שומן" v={+(n.fat / r.servings).toFixed(1)} />
          </Row>
        </Card>
      )}
      <Section title="רכיבים">
        {r.ingredients.map((i) => (
          <Row key={i.foodId} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
            <T.Body>{foodById(i.foodId)?.name ?? i.foodId}</T.Body>
            <T.Muted>{i.grams} {foodById(i.foodId)?.basis === 'ml' ? 'מ״ל' : 'ג׳'}</T.Muted>
          </Row>
        ))}
        {r.allergens.length > 0 && <T.Caption>אלרגנים: {r.allergens.join(', ')}</T.Caption>}
      </Section>
      <Section title="שלבי הכנה">
        {r.steps.map((s, k) => (
          <Row key={k} style={{ alignItems: 'flex-start', marginBottom: 10 }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.textOnAccent, fontFamily: fonts.bold }}>{k + 1}</Text></View>
            <T.Body style={{ flex: 1 }}>{s}</T.Body>
          </Row>
        ))}
      </Section>
      <Section title="הוספה">
        <Row style={{ justifyContent: 'space-between' }}><T.Body>מנות שאכלתי</T.Body><Stepper label="מנות" value={servings} step={0.5} min={0.5} max={r.servings * 2} onChange={setServings} /></Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>{meals.map((m) => <Chip key={m.key} label={m.label} active={meal === m.key} onPress={() => setMeal(m.key)} />)}</View>
        <Row style={{ marginTop: space.md }}>
          <Button style={{ flex: 1 }} title="לרשימת קניות" icon="cart" variant="ghost" onPress={() => { addShopping(shoppingItemsFor(r)); toast('נוסף לרשימת הקניות'); }} />
          <Button style={{ flex: 1 }} title="תכנון להיום" icon="calendar" variant="ghost" onPress={() => {
            // one serving, built from the recipe's ingredients through the central engine
            const items = r.ingredients.map((i) => { const f = foodById(i.foodId)!; const g = Math.round((i.grams / r.servings) * 10) / 10; return { foodId: f.id, name: f.name, amount: g, unitLabel: 'ג׳', grams: g, nutrients: nutrientsFor(f, g) }; });
            plan({ date: dateKey(), meal: r.meal, title: r.name, items, source: 'manual' });
            toast('נוסף לתכנון היום', { label: 'ליומן', onPress: () => router.push('/(tabs)/diary') });
          }} />
        </Row>
      </Section>
    </Screen>
  );
}

function V({ l, v }: { l: string; v: number }) {
  return <View style={{ alignItems: 'center' }}><Text style={[type.value, { color: colors.text, fontSize: 17 }]}>{fmt(v)}</Text><T.Caption>{l}</T.Caption></View>;
}

export default function RecipeDetail() {
  return (
    <Gate feature="recipes">
      <RecipeDetailScreen />
    </Gate>
  );
}
