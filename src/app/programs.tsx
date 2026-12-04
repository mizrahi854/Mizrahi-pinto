import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LightScreen, LCard, Segmented, ls } from '@/components/light';
import { Sheet, Button, toast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useApp, findFood } from '@/store/useApp';
import { WORKOUT_PROGRAMS, MENU_PLANS, type WorkoutProgram, type MenuPlan } from '@/data/programs';
import { programWorkouts, menuMeals, menuDayTotals, menuItem } from '@/lib/programs';
import { MUSCLE_LABELS } from '@/lib/workouts';
import { addDays, dateKey, weekOf, DAY_LONG } from '@/lib/dates';
import { light, colors, fonts, radius, space } from '@/theme/tokens';
import { isMinor } from '@/lib/nutrition';
import { haptic } from '@/lib/haptics';
import { Gate } from '@/components/Gate';

const DAY_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const MEAL_LABEL: Record<string, string> = { breakfast: 'בוקר', lunch: 'צהריים', dinner: 'ערב', snack: 'ביניים' };

/** Ready-made workout programs and menus – preview, pick days, and drop them into the weekly plan. */
function ProgramsScreen() {
  const p = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'workout' | 'menu'>(p.tab === 'menu' ? 'menu' : 'workout');
  const active = useApp((s) => s.activePrograms);
  const removeProgram = useApp((s) => s.removeProgram);
  const [openW, setOpenW] = useState<WorkoutProgram | null>(null);
  const [openM, setOpenM] = useState<MenuPlan | null>(null);
  const activeW = WORKOUT_PROGRAMS.find((x) => x.id === active.workout?.id);
  const activeM = MENU_PLANS.find((x) => x.id === active.menu?.id);

  return (
    <LightScreen title="תוכניות מוכנות" subtitle="אימונים ותפריטים בלחיצה אחת">
      <Segmented value={tab} onChange={setTab} options={[{ key: 'workout', label: 'תוכניות אימון' }, { key: 'menu', label: 'תפריטי תזונה' }]} />

      {tab === 'workout' && activeW && (
        <ActiveCard title={activeW.name} sub={`פעילה · ${active.workout!.weeks} שבועות`} onRemove={() => { const n = removeProgram('workout'); haptic.select(); toast(`התוכנית הוסרה (${n} אימונים עתידיים)`); }} />
      )}
      {tab === 'menu' && activeM && (
        <ActiveCard title={activeM.name} sub={`פעיל · ${active.menu!.days} ימים`} onRemove={() => { const n = removeProgram('menu'); haptic.select(); toast(`התפריט הוסר (${n} ארוחות מתוכננות)`); }} />
      )}

      <View style={{ gap: space.md, marginTop: space.md }}>
        {tab === 'workout'
          ? WORKOUT_PROGRAMS.map((w) => (
              <LCard key={w.id} onPress={() => setOpenW(w)} label={`${w.name}, ${w.level}, ${w.goal}`}>
                <View style={st.rowTop}>
                  <View style={st.iconBox}><Icon name="dumbbell" size={22} color={light.accentText} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={ls.bodyStrong}>{w.name}</Text>
                    <Text style={ls.muted}>{w.goal} · {w.place}</Text>
                  </View>
                  <View style={st.badge}><Text style={st.badgeText}>{w.level}</Text></View>
                </View>
                <Text style={[ls.muted, { marginTop: 8 }]}>{w.summary}</Text>
              </LCard>
            ))
          : MENU_PLANS.map((m) => <MenuCard key={m.id} plan={m} onPress={() => setOpenM(m)} />)}
      </View>
      <Text style={[ls.muted, { textAlign: 'center', marginTop: space.lg }]}>אפשר לשנות, להזיז או למחוק כל אימון וארוחה בתכנון השבועי אחרי ההוספה.</Text>

      <WorkoutSheet program={openW} onClose={() => setOpenW(null)} />
      <MenuSheet plan={openM} onClose={() => setOpenM(null)} />
    </LightScreen>
  );
}

function ActiveCard({ title, sub, onRemove }: { title: string; sub: string; onRemove: () => void }) {
  return (
    <View style={st.active}>
      <Icon name="check" size={18} color="#2E7D4F" />
      <View style={{ flex: 1 }}>
        <Text style={ls.bodyStrong}>{title}</Text>
        <Text style={ls.muted}>{sub}</Text>
      </View>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`הסרת ${title}`} style={st.removeBtn}><Text style={st.removeText}>הסרה</Text></Pressable>
    </View>
  );
}

function MenuCard({ plan, onPress }: { plan: MenuPlan; onPress: () => void }) {
  const userFoods = useApp((s) => s.foods);
  const calories = useApp((s) => !isMinor(s.profile.age));
  const t = useMemo(() => menuDayTotals(plan, (id) => findFood(id, userFoods)), [plan, userFoods]);
  return (
    <LCard onPress={onPress} label={plan.name}>
      <View style={st.rowTop}>
        <View style={st.iconBox}><Icon name="bowl" size={22} color={light.accentText} /></View>
        <View style={{ flex: 1 }}>
          <Text style={ls.bodyStrong}>{plan.name}</Text>
          <Text style={ls.muted}>{plan.summary}</Text>
        </View>
      </View>
      <View style={st.macros}>
        {calories && <Macro v={`${t.kcal}`} l="קק״ל ביום" />}
        <Macro v={`${t.protein} ג׳`} l="חלבון" />
        <Macro v={`${t.carbs} ג׳`} l="פחמימות" />
        <Macro v={`${t.fat} ג׳`} l="שומן" />
      </View>
    </LCard>
  );
}
const Macro = ({ v, l }: { v: string; l: string }) => (
  <View style={st.macro}><Text style={st.macroV}>{v}</Text><Text style={st.macroL}>{l}</Text></View>
);

function StartPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const thisWeek = weekOf(dateKey())[0]!;
  const opts = [
    { k: dateKey(), l: 'מהיום' },
    { k: addDays(thisWeek, 7), l: 'מיום א׳ הבא' },
  ];
  return (
    <View style={st.chips}>
      {opts.map((o) => (
        <Pressable key={o.k} onPress={() => onChange(o.k)} accessibilityRole="radio" accessibilityState={{ selected: value === o.k }} style={[st.chip, value === o.k && st.chipOn]}>
          <Text style={[st.chipText, value === o.k && { color: '#fff' }]}>{o.l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function WorkoutSheet({ program, onClose }: { program: WorkoutProgram | null; onClose: () => void }) {
  const apply = useApp((s) => s.applyProgram);
  const [start, setStart] = useState(dateKey());
  const [weeks, setWeeks] = useState(4);
  const [days, setDays] = useState<number[] | null>(null);
  const [time, setTime] = useState<string | null>('18:00');
  if (!program) return null;
  const chosen = days ?? program.days;
  const toggle = (d: number) => setDays(chosen.includes(d) ? chosen.filter((x) => x !== d) : [...chosen, d]);
  const go = () => {
    if (!chosen.length) return toast('בחר לפחות יום אימון אחד');
    const list = programWorkouts(program, start, weeks, chosen, time);
    apply('workout', { id: program.id, start, weeks }, list, []);
    haptic.success();
    toast(`${list.length} אימונים נוספו לתכנון`, { label: 'לתכנון', onPress: () => router.navigate('/(tabs)/plan') });
    setDays(null);
    onClose();
  };
  return (
    <Sheet visible onClose={() => { setDays(null); onClose(); }} title={program.name} scroll>
      <Text style={st.sMuted}>{program.summary}</Text>
      {program.sessions.map((s) => (
        <View key={s.name} style={st.session}>
          <Text style={st.sTitle}>{s.name} <Text style={st.sMuted}>· {s.durationMin} דק׳</Text></Text>
          <Text style={[st.sMuted, { marginBottom: 4 }]}>{s.muscles.map((m) => MUSCLE_LABELS[m]).join(' · ')}</Text>
          {s.exercises.map((e) => <Text key={e} style={st.ex}>• {e}</Text>)}
        </View>
      ))}
      <Text style={st.label}>ימי אימון</Text>
      <View style={st.chips}>
        {DAY_SHORT.map((l, d) => (
          <Pressable key={d} onPress={() => toggle(d)} accessibilityRole="checkbox" accessibilityState={{ checked: chosen.includes(d) }} accessibilityLabel={DAY_LONG[d]} style={[st.day, chosen.includes(d) && st.chipOn]}>
            <Text style={[st.chipText, chosen.includes(d) && { color: '#fff' }]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={st.label}>שעה ותזכורת</Text>
      <View style={st.chips}>
        {(['07:00', '12:00', '18:00', '20:00', null] as const).map((t) => (
          <Pressable key={t ?? 'none'} onPress={() => setTime(t)} accessibilityRole="radio" accessibilityState={{ selected: time === t }} style={[st.chip, time === t && st.chipOn]}>
            <Text style={[st.chipText, time === t && { color: '#fff' }]}>{t ?? 'בלי שעה'}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={st.label}>התחלה</Text>
      <StartPicker value={start} onChange={setStart} />
      <Text style={st.label}>משך</Text>
      <View style={st.chips}>
        {[2, 4, 8, 12].map((n) => (
          <Pressable key={n} onPress={() => setWeeks(n)} accessibilityRole="radio" accessibilityState={{ selected: weeks === n }} style={[st.chip, weeks === n && st.chipOn]}>
            <Text style={[st.chipText, weeks === n && { color: '#fff' }]}>{n} שבועות</Text>
          </Pressable>
        ))}
      </View>
      <Button title={`הוספה לתכנון · ${chosen.length * weeks} אימונים`} icon="plus" onPress={go} style={{ marginTop: space.lg }} />
    </Sheet>
  );
}

function MenuSheet({ plan, onClose }: { plan: MenuPlan | null; onClose: () => void }) {
  const apply = useApp((s) => s.applyProgram);
  const userFoods = useApp((s) => s.foods);
  const calories = useApp((s) => !isMinor(s.profile.age));
  const [start, setStart] = useState(dateKey());
  const [n, setN] = useState(7);
  const [day, setDay] = useState(0);
  if (!plan) return null;
  const find = (id: string) => findFood(id, userFoods);
  const d = plan.days[day % plan.days.length]!;
  const go = () => {
    const meals = menuMeals(plan, start, n, find);
    apply('menu', { id: plan.id, start, days: n }, [], meals);
    haptic.success();
    toast(`${meals.length} ארוחות נוספו לתכנון`, { label: 'לתכנון', onPress: () => router.navigate('/(tabs)/plan') });
    onClose();
  };
  return (
    <Sheet visible onClose={() => { setDay(0); onClose(); }} title={plan.name} scroll>
      <Text style={st.sMuted}>{plan.summary}</Text>
      <View style={[st.chips, { marginTop: space.sm }]}>
        {plan.days.map((_, i) => (
          <Pressable key={i} onPress={() => setDay(i)} accessibilityRole="tab" accessibilityState={{ selected: day === i }} style={[st.chip, day === i && st.chipOn]}>
            <Text style={[st.chipText, day === i && { color: '#fff' }]}>יום {i + 1}</Text>
          </Pressable>
        ))}
      </View>
      {Object.entries(d).map(([meal, lines]) => (
        <View key={meal} style={st.session}>
          <Text style={st.sTitle}>{MEAL_LABEL[meal]}</Text>
          {(lines ?? []).map(([id, u, a]) => {
            const it = menuItem(find(id), u, a);
            if (!it) return null;
            return <Text key={id + u} style={st.ex}>• {it.name} – {it.amount} {it.unitLabel}{calories && it.nutrients.kcal != null ? ` · ${it.nutrients.kcal} קק״ל` : ''}</Text>;
          })}
        </View>
      ))}
      <Text style={st.label}>התחלה</Text>
      <StartPicker value={start} onChange={setStart} />
      <Text style={st.label}>לכמה ימים</Text>
      <View style={st.chips}>
        {[3, 7, 14].map((k) => (
          <Pressable key={k} onPress={() => setN(k)} accessibilityRole="radio" accessibilityState={{ selected: n === k }} style={[st.chip, n === k && st.chipOn]}>
            <Text style={[st.chipText, n === k && { color: '#fff' }]}>{k} ימים</Text>
          </Pressable>
        ))}
      </View>
      <Button title="הוספה לתכנון" icon="plus" onPress={go} style={{ marginTop: space.lg }} />
      <Text style={[st.sMuted, { textAlign: 'center', marginTop: space.sm }]}>כשאוכלים ארוחה מתוכננת מסמנים ״נאכל״ והיא עוברת ליומן.</Text>
    </Sheet>
  );
}

const st = StyleSheet.create({
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 46, height: 46, borderRadius: 14, backgroundColor: 'rgba(245,121,37,0.12)', alignItems: 'center', justifyContent: 'center' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: light.cardSoft },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12, color: light.text2 },
  active: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.md, padding: 14, borderRadius: radius.lg, backgroundColor: '#E8F5EC' },
  removeBtn: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: '#fff', justifyContent: 'center' },
  removeText: { fontFamily: fonts.semibold, fontSize: 14, color: '#C2361B' },
  macros: { flexDirection: 'row', gap: 8, marginTop: 12 },
  macro: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, backgroundColor: light.cardSoft },
  macroV: { fontFamily: fonts.bold, fontSize: 15, color: light.text },
  macroL: { fontFamily: fonts.regular, fontSize: 11.5, color: light.text2 },
  session: { marginTop: space.md, padding: 14, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: colors.border },
  ex: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 22, color: colors.text },
  sTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text },
  sMuted: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.text2 },
  label: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, marginTop: space.lg, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  day: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
});

export default function Programs() {
  return (
    <Gate feature="workoutPlan">
      <ProgramsScreen />
    </Gate>
  );
}
