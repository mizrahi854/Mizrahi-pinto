import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { HeroScreen } from '@/components/HeroScreen';
import { Card, Row, T, ListItem, Section, Stat, Badge, Tap } from '@/components/ui';
import { Icon, IconName } from '@/components/Icon';
import { usePremiumStatus, useCan } from '@/components/Gate';
import { useApp, tracksCalories } from '@/store/useApp';
import { isAdult } from '@/lib/nutrition';
import { supabaseConfigured } from '@/lib/supabase';
import { haptic } from '@/lib/haptics';
import { colors, fonts, space } from '@/theme/tokens';

/** Profile – direct buttons first (progress, calculators, BMI, settings, Premium), then clear categories. Everything ≤ 2 taps. */
export default function Profile() {
  const profile = useApp((s) => s.profile);
  const session = useApp((s) => s.session);
  const workouts = useApp((s) => s.workouts);
  const entries = useApp((s) => s.entries);
  const challenges = useApp((s) => s.challenges);
  const reminders = useApp((s) => s.reminders);
  const status = usePremiumStatus();
  const premium = useCan('weeklyPlanner');
  const daysLogged = new Set(entries.map((e) => e.date)).size;
  const done = workouts.filter((w) => w.status === 'done' && !w.rest).length;
  const adult = isAdult(profile.age);
  const calories = tracksCalories(profile);
  const initial = (profile.name.trim()[0] ?? 'M').toUpperCase();
  const premiumBadge = premium ? 'פעיל' : status === 'PREMIUM_PENDING' ? 'ממתין' : 'BASIC';
  return (
    <HeroScreen title={profile.name || 'הפרופיל שלי'} label={session?.email ?? (session?.mode === 'local' ? 'שמירה במכשיר · אפשר להתחבר בהגדרות' : '')} heroHeight={270} progress={Math.min(1, daysLogged / 30)}
      above={<View style={{ position: 'absolute', top: -6, width: 0, height: 0 }} />}>
      <View style={{ alignItems: 'center', marginTop: -40, marginBottom: space.md }}>
        <View style={st.avatar} accessibilityLabel="תמונת פרופיל">
          <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 30 }}>{initial}</Text>
        </View>
      </View>

      {/* direct buttons */}
      <View style={st.tiles}>
        <Tile icon="trend" title="התקדמות" onPress={() => router.push('/reports')} />
        <Tile icon="calc" title="מחשבונים" onPress={() => router.push('/tools')} />
        {adult && <Tile icon="body" title="BMI" onPress={() => router.push('/bmi')} />}
        <Tile icon="settings" title="הגדרות" onPress={() => router.push('/settings')} />
        <Tile icon="crown" title="Premium" onPress={() => router.push('/premium')} accent />
      </View>

      <Card>
        <Row>
          <Stat value={String(daysLogged)} label="ימי תיעוד" icon="calendar" />
          <Stat value={String(done)} label="אימונים שהושלמו" icon="dumbbell" />
          <Stat value={String(challenges.filter((c) => !c.finished).length)} label="אתגרים פעילים" icon="trophy" />
        </Row>
      </Card>

      <Section title="החשבון שלי">
        <ListItem icon="user" title="פרטים אישיים" subtitle={[profile.name, profile.age ? `גיל ${profile.age}` : null].filter(Boolean).join(' · ') || 'שם, גיל ופרטים'} onPress={() => router.push('/my-data')} />
        <ListItem icon="edit" title="עריכת השאלון והתוכנית" subtitle={`${profile.trainingDays.length} אימונים בשבוע · ${profile.trainingTime || 'ללא שעה קבועה'}`} onPress={() => router.push({ pathname: '/onboarding', params: { edit: '1' } })} />
        <ListItem icon="crown" title="ניהול Premium" right={<Badge text={premiumBadge} />} onPress={() => router.push('/premium')} />
        <ListItem icon="logout" title="ניהול חשבון והתנתקות" subtitle={session?.mode === 'supabase' ? 'מחובר לענן' : 'שמירה במכשיר'} onPress={() => router.push('/settings')} />
      </Section>

      <Section title="תזונה ומדדים">
        <ListItem icon="flag" title="היעדים שלי" subtitle={adult && calories && profile.calorieTarget ? `${profile.calorieTarget.toLocaleString()} קק״ל ביום` : adult ? 'אפשר להגדיר בכל שלב' : 'הרגלים ושגרה'} onPress={() => router.push('/my-data')} />
        {adult && <ListItem icon="body" title="מחשבון BMI" subtitle="גובה, משקל ותוצאה עם הסבר" onPress={() => router.push('/bmi')} />}
        <ListItem icon="calc" title={adult ? 'מחשבוני אנרגיה (BMR · TDEE)' : 'מחשבונים וכלים'} subtitle={adult ? 'הערכת צריכת אנרגיה – לא יעד מחייב' : 'ערכים לפי כמות · גרמים ומנות'} onPress={() => router.push('/tools')} />
        {adult && <ListItem icon="weight" title="עדכון מדדים והיסטוריה" subtitle="מדידות וגרפים" onPress={() => router.push('/measurements')} />}
        <ListItem icon="bowl" title="תוכנית תזונה" onPress={() => router.push('/menu-plan')} />
        <ListItem icon="list" title="ארוחות שמורות" onPress={() => router.push('/saved-meals')} />
        <ListItem icon="cart" title="רשימת קניות" onPress={() => router.push('/shopping')} />
        <ListItem icon="food" title="מתכונים והמלצות" onPress={() => router.push('/recipes')} />
      </Section>

      <Section title="אימונים">
        <ListItem icon="dumbbell" title="תוכנית אימונים" subtitle="תוכניות מוכנות או משלך" onPress={() => router.push({ pathname: '/programs', params: { tab: 'workout' } })} />
        <ListItem icon="calendar" title="ימי ושעות אימון" subtitle={`${profile.trainingDays.length} ימים · ${profile.trainingTime || 'ללא שעה קבועה'}`} onPress={() => router.push('/my-data')} />
        <ListItem icon="alarm" title="תזכורות" subtitle={`${reminders.filter((r) => r.enabled).length} פעילות`} onPress={() => router.push('/alarm')} />
      </Section>

      <Section title="התקדמות">
        <ListItem icon="chart" title="סטטיסטיקות וגרפים" onPress={() => router.push('/reports')} />
        <ListItem icon="trophy" title="ימים לניצחון ואתגרים" onPress={() => router.push('/victory')} />
        <ListItem icon="star" title="תוכנית שישי-שבת" onPress={() => router.push('/shabbat')} />
        <ListItem icon="cloche" title="מצב מסעדה" subtitle="מנות ומסעדות מועדפות" onPress={() => router.push('/restaurant')} />
      </Section>

      <Section title="הגדרות">
        <ListItem icon="bell" title="התראות" subtitle="קטגוריות, שעות שקטות ומצב שבת" onPress={() => router.push('/notif-settings')} />
        <ListItem icon="settings" title="נגישות, שפה, פרטיות וסנכרון" onPress={() => router.push('/settings')} />
        <ListItem icon="download" title="ניהול נתונים" subtitle="ייצוא, גיבוי ומחיקה" onPress={() => router.push('/settings')} />
        <ListItem icon="help" title="עזרה ודיווח" onPress={() => router.push('/help')} />
      </Section>
      {!supabaseConfigured && <T.Caption style={{ textAlign: 'center', marginTop: space.md }}>השרת עדיין לא מחובר: הנתונים נשמרים במכשיר זה בלבד.</T.Caption>}
    </HeroScreen>
  );
}

function Tile({ icon, title, onPress, accent }: { icon: IconName; title: string; onPress: () => void; accent?: boolean }) {
  return (
    <Tap onPress={() => { haptic.select(); onPress(); }} label={title} style={{ flex: 1 }}>
      <View style={[st.tile, accent && st.tileAccent]}>
        <Icon name={icon} size={24} color={accent ? colors.textOnAccent : colors.accent} strokeWidth={1.9} />
        <Text style={[st.tileText, accent && { color: colors.textOnAccent }]} numberOfLines={1}>{title}</Text>
      </View>
    </Tap>
  );
}

const st = StyleSheet.create({
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.emberMid, borderWidth: 2, borderColor: colors.accentLight, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', gap: 6, marginBottom: space.md },
  tile: { minHeight: 76, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 2, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
  tileAccent: { backgroundColor: colors.accent, borderColor: 'rgba(255,210,170,0.6)' },
  tileText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.text },
});
