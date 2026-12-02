import { findOffByBarcode } from '@/lib/catalog';
import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Pressable, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Screen, Button, Field, T, Card, toast, Empty } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { ProductImage } from '@/components/ProductImage';
import { lookupBarcode } from '@/lib/openFoodFacts';
import { unitsFor, computeFoodEntry } from '@/lib/engine';
import { useApp, useAllFoods } from '@/store/useApp';
import { useLogTarget, useMeals } from '@/store/selectors';
import type { Food, FoodEntry } from '@/data/types';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';
import { setupBarcodeWasm } from '@/lib/barcodeWasm';

setupBarcodeWasm();

/** the product's own serving when it has one, otherwise 100 g / ml */
function defaultPortion(f: Food) {
  const unit = unitsFor(f).find((u) => u.grams != null) ?? unitsFor(f)[0]!;
  const amount = unit.grams == null ? 100 : 1;
  return { unit, amount, grams: computeFoodEntry(f, amount, unit).grams };
}

/** 20 Barcode scan – camera (phone app and mobile browser) or typed code. Scanned products go straight into the diary. */
export default function Barcode() {
  const p = useLocalSearchParams<{ meal?: string; date?: string }>();
  const [perm, requestPerm] = useCameraPermissions();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const [added, setAdded] = useState<{ entry: FoodEntry; food: Food }[]>([]);
  const last = useRef<{ code: string; at: number } | null>(null);
  const upsertFood = useApp((s) => s.upsertFood);
  const addFoodToLog = useApp((s) => s.addFoodToLog);
  const removeEntry = useApp((s) => s.removeEntry);
  const foodsAll = useAllFoods();
  const target = useLogTarget(p.meal, p.date);
  const meals = useMeals();
  const [meal, setMeal] = useState(target.meal);

  const resolve = async (raw: string) => {
    const c = raw.replace(/\D/g, '');
    if (c.length < 6) return toast('ברקוד לא תקין');
    // the camera reports the same code many times per second: add it again only after it left the frame
    // for a moment (so two yogurts can be scanned one after the other, but one held yogurt counts once)
    const seen = last.current;
    last.current = { code: c, at: Date.now() };
    if (seen && seen.code === c && Date.now() - seen.at < 2500) return;
    setBusy(true);
    setNotFound(null);
    try {
      const local = foodsAll.find((f) => f.barcode === c) ?? findOffByBarcode(c);
      const food = local ?? (await lookupBarcode(c));
      if (!food) {
        setNotFound(c);
        haptic.warn();
        return;
      }
      upsertFood(food);
      if (!auto) {
        haptic.success();
        router.push(`/food/${food.id}`);
        return;
      }
      const { unit, amount, grams } = defaultPortion(food);
      const entry = addFoodToLog(food, amount, unit.label, meal, target.date, grams);
      haptic.success();
      setAdded((a) => [{ entry, food }, ...a.filter((x) => x.entry.id !== entry.id)]);
      setCode('');
      toast(`${food.name} נוסף ליומן`, { label: 'ביטול', onPress: () => { removeEntry(entry.id); setAdded((a) => a.filter((x) => x.entry.id !== entry.id)); } });
    } catch (e) {
      last.current = null;
      toast(e instanceof Error && e.message === 'ברקוד לא תקין' ? e.message : 'אין חיבור למאגר. אפשר להזין את התווית ידנית.');
    } finally {
      setBusy(false);
    }
  };

  const mealLabel = meals.find((m) => m.key === meal)?.label ?? 'יומן';

  return (
    <Screen title="סריקת ברקוד">
      {perm?.granted ? (
        <View style={styles.cam}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={busy || notFound ? undefined : ({ data }) => resolve(data)}
          />
          <View style={styles.frame} pointerEvents="none" />
          <View style={styles.camHint} pointerEvents="none"><Text style={styles.camHintText}>{auto ? `כוון לברקוד · נוסף אוטומטית ל${mealLabel}` : 'כוון לברקוד'}</Text></View>
          {busy && <View style={styles.busy}><ActivityIndicator color={colors.accent} size="large" /></View>}
        </View>
      ) : (
        <Card style={{ gap: 10, alignItems: 'center' }}>
          <Icon name="barcode" size={40} color={colors.accent} />
          <T.H>סריקה במצלמה</T.H>
          <T.Muted style={{ textAlign: 'center' }}>המצלמה משמשת רק לקריאת הברקוד. שום תמונה לא נשמרת.</T.Muted>
          {perm?.canAskAgain !== false ? <Button title="פתיחת מצלמה" icon="camera" onPress={requestPerm} /> : <T.Muted style={{ textAlign: 'center' }}>הגישה למצלמה נחסמה. אפשר לאשר בהגדרות הטלפון, או להקליד את המספר.</T.Muted>}
        </Card>
      )}

      <View style={styles.opts}>
        <Pressable onPress={() => { haptic.select(); setAuto(!auto); }} accessibilityRole="switch" accessibilityState={{ checked: auto }} accessibilityLabel="הוספה אוטומטית ליומן" style={[styles.toggle, auto && styles.toggleOn]}>
          <Icon name={auto ? 'check' : 'plus'} size={16} color={auto ? colors.textOnAccent : colors.text} />
          <Text style={[styles.toggleText, auto && { color: colors.textOnAccent }]}>הוספה אוטומטית ליומן</Text>
        </Pressable>
      </View>
      {auto && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.meals}>
          {meals.map((m) => (
            <Pressable key={m.key} onPress={() => setMeal(m.key)} accessibilityRole="radio" accessibilityState={{ selected: meal === m.key }} style={[styles.meal, meal === m.key && styles.mealOn]}>
              <Text style={[styles.mealText, meal === m.key && { color: colors.textOnAccent }]}>{m.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {added.length > 0 && (
        <Card style={{ gap: 8, marginTop: space.md }}>
          <T.H>נוספו עכשיו ({added.length})</T.H>
          {added.map(({ entry, food }) => (
            <View key={entry.id} style={styles.addedRow}>
              <ProductImage food={food} size="thumb" style={{ width: 44, height: 44, borderRadius: 12 }} />
              <Pressable style={{ flex: 1 }} onPress={() => router.push(`/food/${food.id}`)} accessibilityRole="button" accessibilityLabel={`${food.name}, ${entry.amount} ${entry.unitLabel}. פתיחה`}>
                <Text style={styles.addedName} numberOfLines={1}>{food.name}</Text>
                <Text style={styles.addedSub}>{entry.amount} {entry.unitLabel}{entry.nutrients.kcal != null ? ` · ${entry.nutrients.kcal} קק״ל` : ''}</Text>
              </Pressable>
              <Pressable onPress={() => { removeEntry(entry.id); setAdded((a) => a.filter((x) => x.entry.id !== entry.id)); haptic.select(); }} accessibilityRole="button" accessibilityLabel={`הסרת ${food.name}`} style={styles.del}>
                <Icon name="close" size={18} color={colors.text2} />
              </Pressable>
            </View>
          ))}
          <Button title="סיום · ליומן" variant="soft" onPress={() => router.replace({ pathname: '/(tabs)/diary', params: { date: target.date } })} />
        </Card>
      )}

      <View style={{ marginTop: space.xl }}>
        <Field label="הקלדת ברקוד" value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="7290000000000" onSubmitEditing={() => { last.current = null; resolve(code); }} />
        <Button title={auto ? 'הוספה ליומן' : 'חיפוש'} icon={auto ? 'plus' : 'search'} onPress={() => { last.current = null; resolve(code); }} loading={busy} />
      </View>

      {notFound && (
        <Empty icon="barcode" title="המוצר לא נמצא במאגר" text={`ברקוד ${notFound}. אפשר להוסיף אותו מהתווית – הוא יישמר אצלך ובפעם הבאה ייסרק מיד.`} action="הזנת תווית" onAction={() => router.replace({ pathname: '/food-new', params: { barcode: notFound } })} />
      )}
      {notFound && <Button title="סריקה נוספת" variant="ghost" onPress={() => { setNotFound(null); last.current = null; }} />}
      <T.Caption style={{ textAlign: 'center', marginTop: space.lg }}>נוספת מנה אחת לפי התווית (או 100 ג׳). אפשר לשנות כמות בלחיצה על המוצר.</T.Caption>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cam: { height: 360, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#000', borderWidth: 1, borderColor: colors.border },
  frame: { position: 'absolute', top: '30%', left: '12%', right: '12%', height: '36%', borderWidth: 2, borderColor: colors.accent, borderRadius: 18 },
  camHint: { position: 'absolute', bottom: 14, left: 14, right: 14, alignItems: 'center' },
  camHintText: { fontFamily: fonts.semibold, fontSize: 13.5, color: '#fff', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, overflow: 'hidden' },
  busy: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)' } as any,
  opts: { flexDirection: 'row', marginTop: space.md },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: colors.border },
  toggleOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  toggleText: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.text },
  meals: { flexDirection: 'row', gap: 8, paddingVertical: space.sm },
  meal: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  mealOn: { backgroundColor: colors.accentLight, borderColor: colors.accentLight },
  mealText: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  addedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addedName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  addedSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.text2 },
  del: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
