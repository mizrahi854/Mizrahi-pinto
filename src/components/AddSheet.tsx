import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Platform, KeyboardAvoidingView } from 'react-native';
import { router } from 'expo-router';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, SlideInDown, useReducedMotion } from 'react-native-reanimated';
import { Icon } from './Icon';
import { Tap, useDragToClose } from './ui';
import { MAX_W } from './Brand';
import { useApp } from '@/store/useApp';
import { useMeals, useLogTarget } from '@/store/selectors';
import { prettyDate } from '@/lib/dates';
import { goBack } from '@/lib/nav';
import { useReduceTransparency } from '@/lib/a11y';
import { colors, fonts } from '@/theme/tokens';
import { isMinor } from '@/lib/nutrition';
import { haptic } from '@/lib/haptics';
import { useCan } from './Gate';
import type { IconName } from './Icon';

const INK = '#131416';
const MUTED = '#55575C';

/**
 * "הוסף ליומן" – the Log-Food sheet. The screen behind blurs, a light glass sheet rises:
 * meal / calories toggle, six glass tiles, recent foods, quick calories (adults who track calories),
 * and (from the central +) planning shortcuts.
 */
export function AddSheet({ planning, pMeal, pDate }: { planning?: boolean; pMeal?: string; pDate?: string }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const solid = useReduceTransparency();
  const target = useLogTarget(pMeal, pDate);
  const [meal, setMeal] = useState(target.meal);
  const date = target.date;
  const meals = useMeals();
  const calories = useApp((s) => !isMinor(s.profile.age));
  const setLogCtx = useApp((s) => s.setLogCtx);
  React.useEffect(() => { setLogCtx(date, meal); }, [date, meal, setLogCtx]);
  const premium = useCan('weeklyPlanner');
  const close = () => goBack();
  const drag = useDragToClose(close);
  const go = (href: any) => { goBack(); setTimeout(() => router.push(href), 40); };
  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.root}>
      <Animated.View entering={FadeIn.duration(180)} style={StyleSheet.absoluteFill}>
        {!solid && <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />}
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,9,10,0.45)' }]} onPress={close} accessibilityLabel="סגירה" accessibilityRole="button" />
      </Animated.View>
      <Animated.View entering={reduce ? undefined : SlideInDown.springify().damping(22).stiffness(230)} style={[st.wrap, drag.style]} accessibilityViewIsModal>
        <View style={[st.sheet, { paddingBottom: insets.bottom + 14 }, solid && { backgroundColor: '#ECECEF' }]}>
          {!solid && <BlurView intensity={70} tint="light" style={StyleSheet.absoluteFill} />}
          {!solid && <LinearGradient colors={['rgba(246,246,248,0.80)', 'rgba(232,233,236,0.90)']} style={StyleSheet.absoluteFill} pointerEvents="none" />}
          <View style={st.warm} pointerEvents="none" />
          <View {...drag.handlers} style={{ paddingTop: 10 }}>
            <View style={st.grabber} accessibilityLabel="גרירה למטה לסגירה" />
            <View style={st.titleRow}>
              <Icon name="calendar" size={30} color={INK} strokeWidth={1.8} />
              <Text style={st.title} accessibilityRole="header">הוסף ליומן</Text>
            </View>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ maxHeight: 600 }}>
            {/* three distinct actions: a meal of several products, one food, or a plain calorie number */}
            <View style={st.two}>
              <Tap onPress={() => go({ pathname: '/basket', params: { meal, date } })} label="הוסף ארוחה. כמה מוצרים בארוחה אחת, עם סיכום מתעדכן" style={{ flex: 1 }}>
                <View style={[st.big, st.bigOn]}>
                  <LinearGradient colors={['#E8691F', colors.accentButton]} style={StyleSheet.absoluteFill} />
                  <Icon name="bowl" size={36} color="#fff" strokeWidth={1.7} />
                  <Text style={[st.bigTitle, { color: '#fff' }]}>הוסף ארוחה</Text>
                  <Text style={[st.bigSub, { color: 'rgba(255,255,255,0.88)' }]}>כמה מוצרים{'\n'}בארוחה אחת</Text>
                </View>
              </Tap>
              <Tap onPress={() => go({ pathname: '/foods', params: { focus: '1', meal, date } })} label="הוסף מאכל. חיפוש מוצר, בחירת כמות, הערכים מחושבים" style={{ flex: 1 }}>
                <View style={st.big}>
                  <Icon name="food" size={36} color={colors.accentButton} strokeWidth={1.7} />
                  <Text style={st.bigTitle}>הוסף מאכל</Text>
                  <Text style={st.bigSub}>מוצר אחד{'\n'}וכמות</Text>
                </View>
              </Tap>
              <Tap onPress={() => go({ pathname: '/add-calories', params: { date } })} label={calories ? 'הוסף קלוריות. מספר בלבד, או גרמים של חלבון, פחמימות ושומן' : 'הזנה ידנית'} style={{ flex: 1 }}>
                <View style={st.big}>
                  <Icon name={calories ? 'flame' : 'edit'} size={36} color={colors.accentButton} strokeWidth={1.7} />
                  <Text style={st.bigTitle}>{calories ? 'הוסף קלוריות' : 'הזנה ידנית'}</Text>
                  <Text style={st.bigSub}>{calories ? 'מספר בלבד\nבלי מוצר' : 'שם המאכל\nבלבד'}</Text>
                </View>
              </Tap>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.meals} accessibilityRole="radiogroup">
              {meals.map((m) => (
                <Pressable key={m.key} onPress={() => { haptic.select(); setMeal(m.key); }} accessibilityRole="radio" accessibilityState={{ selected: meal === m.key }} accessibilityLabel={m.label} style={[st.mealChip, meal === m.key && st.mealOn]}>
                  <Text style={[st.mealText, meal === m.key && { color: '#fff' }]}>{m.label}</Text>
                </Pressable>
              ))}
              <Text style={st.when}>{prettyDate(date)}</Text>
            </ScrollView>

            {/* secondary actions – only what this user can actually open */}
            <View style={st.hr} />
            <View style={st.grid}>
              {([
                { icon: 'barcode', title: 'סריקת ברקוד', href: { pathname: '/barcode', params: { meal, date } } },
                premium && { icon: 'camera', title: 'צילום ארוחה', href: { pathname: '/meal-photo', params: { meal, date } } },
                { icon: 'star', title: 'מוצרים מועדפים', href: { pathname: '/foods', params: { cat: 'fav', meal, date } } },
                { icon: 'list', title: 'ארוחות שמורות', href: { pathname: '/saved-meals', params: { meal, date } } },
                premium && { icon: 'dumbbell', title: 'הוספת אימון', href: { pathname: '/workout', params: { date } } },
                premium && { icon: 'alarm', title: 'הוספת תזכורת', href: { pathname: '/alarm', params: { new: '1' } } },
              ].filter(Boolean) as { icon: IconName; title: string; href: any }[]).map((a) => (
                <View key={a.title} style={st.tileWrap}>
                  <Tap onPress={() => go(a.href)} label={a.title}>
                    <View style={st.tile}>
                      <Icon name={a.icon} size={26} color={colors.accentButton} strokeWidth={1.8} />
                      <Text style={st.tileTitle} numberOfLines={2}>{a.title}</Text>
                    </View>
                  </Tap>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const glassTile = Platform.OS === 'web' ? ({ boxShadow: '0 8px 24px rgba(20,22,30,0.08), inset 0 1px 0 rgba(255,255,255,0.9)' } as any) : { shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } };

const st = StyleSheet.create({
  two: { flexDirection: 'row', gap: 8, marginTop: 6 },
  big: { minHeight: 160, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)' },
  bigOn: { borderColor: 'transparent' },
  bigTitle: { fontFamily: fonts.bold, fontSize: 16, color: INK, textAlign: 'center' },
  bigSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#5F6166', textAlign: 'center' },
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  wrap: { width: '100%', maxWidth: MAX_W },
  sheet: { borderTopLeftRadius: 40, borderTopRightRadius: 40, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 18 },
  warm: { position: 'absolute', top: -120, left: -80, width: 260, height: 200, borderRadius: 130, backgroundColor: 'rgba(245,121,37,0.06)' },
  grabber: { width: 48, height: 5, borderRadius: 3, backgroundColor: 'rgba(19,20,22,0.22)', alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 14 },
  title: { fontFamily: fonts.bold, fontSize: 28, color: INK },
  seg: { flexDirection: 'row', padding: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', gap: 4 },
  segItem: { flex: 1, minHeight: 52, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
  segOn: {},
  segText: { fontFamily: fonts.bold, fontSize: 17, color: INK },
  meals: { gap: 8, paddingVertical: 12, alignItems: 'center' },
  mealChip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.6)', borderWidth: 1, borderColor: 'rgba(19,20,22,0.08)', justifyContent: 'center' },
  mealOn: { backgroundColor: INK, borderColor: INK },
  mealText: { fontFamily: fonts.semibold, fontSize: 14.5, color: INK },
  when: { fontFamily: fonts.regular, fontSize: 13, color: MUTED, paddingHorizontal: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  tileWrap: { width: '33.333%', padding: 5 },
  tile: { minHeight: 88, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 6, backgroundColor: 'rgba(255,255,255,0.62)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', ...glassTile },
  tileTitle: { fontFamily: fonts.bold, fontSize: 14, color: INK, textAlign: 'center' },
  tileSub: { fontFamily: fonts.regular, fontSize: 12.5, color: MUTED, textAlign: 'center' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 6 },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 8, paddingEnd: 6, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.7)' },
  recentName: { fontFamily: fonts.semibold, fontSize: 15, color: INK },
  plus: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentButton, alignItems: 'center', justifyContent: 'center' },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(19,20,22,0.15)', marginVertical: 14 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, paddingStart: 14, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.6)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)', ...glassTile },
  quickLabel: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 17, color: INK },
  quickField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 50, borderRadius: 999, backgroundColor: 'rgba(19,20,22,0.05)', paddingHorizontal: 10 },
  quickInput: { flex: 1, fontFamily: fonts.bold, fontSize: 28, color: INK, textAlign: 'center', minWidth: 50, outlineStyle: 'none' } as any,
  unit: { fontFamily: fonts.medium, fontSize: 14, color: MUTED },
  save: { minHeight: 50, paddingHorizontal: 18, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, overflow: 'hidden' },
  saveText: { fontFamily: fonts.bold, fontSize: 17, color: '#fff' },
  planRow: { flexDirection: 'row', gap: 8 },
  planBtn: { minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)' },
  planText: { fontFamily: fonts.semibold, fontSize: 13, color: INK },
});
