import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing, useReducedMotion } from 'react-native-reanimated';
import { colors, type } from '@/theme/tokens';

const MIN = 15;
const MAX = 40;
const ZONES: { to: number; label: string; color: string }[] = [
  { to: 18.5, label: 'תת-משקל', color: '#5B7C99' },
  { to: 25, label: 'טווח תקין', color: '#6E8B5A' },
  { to: 30, label: 'עודף משקל', color: '#C9A13A' },
  { to: MAX, label: 'השמנה', color: '#B5532B' },
];
const pct = (v: number) => Math.max(0, Math.min(1, (v - MIN) / (MAX - MIN)));

/** Adult BMI scale with ticks (18.5 / 25 / 30) and an animated position marker. Informational only. */
export function BmiGauge({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(reduce ? pct(value) : 0);
  useEffect(() => { p.set(reduce ? pct(value) : withTiming(pct(value), { duration: 900, easing: Easing.out(Easing.cubic) })); }, [value, reduce, p]);
  const marker = useAnimatedStyle(() => ({ left: `${p.get() * 100}%` }));
  return (
    <View style={{ alignSelf: 'stretch' }} accessible accessibilityLabel={`BMI ${value}`}>
      <View style={s.bar}>
        {ZONES.map((z, i) => { const w = ((z.to - (i ? ZONES[i - 1]!.to : MIN)) / (MAX - MIN)) * 100; return <View key={z.label} style={{ width: `${w}%`, height: '100%', backgroundColor: z.color }} />; })}
        <Animated.View style={[s.marker, marker]} />
      </View>
      <View style={s.ticks}>
        {[18.5, 25, 30].map((t) => <Text key={t} style={[s.tick, { left: `${pct(t) * 100}%` }]}>{t}</Text>)}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  bar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'visible', direction: 'ltr' as any },
  marker: { position: 'absolute', top: -5, width: 6, height: 24, marginLeft: -3, borderRadius: 3, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.bg },
  ticks: { height: 18, marginTop: 6, direction: 'ltr' as any },
  tick: { position: 'absolute', marginLeft: -10, ...type.caption, color: colors.text3 },
});
