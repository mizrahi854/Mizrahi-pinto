import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { syncEntitlement } from '@/lib/sync';
import { goBack } from '@/lib/nav';
import { View, Text, StyleSheet, ScrollView, Linking } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { Logo, useScreenWidth } from '@/components/Brand';
import { Button, IconButton, Row, Sheet, T, Tap, Badge, toast, Field } from '@/components/ui';
import { Icon, IconName } from '@/components/Icon';
import { MUSCLE_ART } from '@/data/media';
import { colors, fonts, radius, space, type } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';
import { useApp } from '@/store/useApp';
import { buildRequestMessage, whatsappUrl, effectiveStatus, defaultPremium } from '@/lib/premium';

type Feature = { icon: IconName; title: string; desc: string };
const PAGES: Feature[][] = [
  [
    { icon: 'camera', title: 'זיהוי מזון בתמונה', desc: 'צילום ארוחה והצעת רכיבים וכמויות לאישור שלך. ממתין לחיבור השירות – לא מוצגת הערכה מזויפת.' },
    { icon: 'barcode', title: 'סריקת ברקודים', desc: 'סריקה וחיפוש במאגר מוצרים ישראליים (Open Food Facts).' },
    { icon: 'calendar', title: 'תוכנית שבועית אישית', desc: 'אימונים, ארוחות ואירועים מראשון עד שבת – עם השוואה בין התכנון לביצוע.' },
    { icon: 'dumbbell', title: 'ניהול תוכנית אימונים', desc: 'תבנית קבועה, שכפול לשבוע הבא, האימון הבא במסך הבית.' },
    { icon: 'food', title: 'מצב מסעדה', desc: 'תכנון יציאה, בחירת מנה מראש, מנות ומסעדות מועדפות. הערכות מסומנות בבירור.' },
    { icon: 'star', title: 'תוכנית שישי-שבת', desc: 'ארוחות משפחתיות, מאכלי שבת, רשימת קניות ושקט בשבת.' },
  ],
  [
    { icon: 'bowl', title: 'המלצות ותכנון ארוחות', desc: 'מתכונים, תכנון ארוחות ורשימות קניות.' },
    { icon: 'sparkle', title: 'מאמן אישי חכם', desc: 'הצעות לאישור שלך בלבד. יחובר בהמשך.' },
    { icon: 'calc', title: 'מחשבונים מותאמי גיל', desc: 'BMI, BMR ו-TDEE למבוגרים, מחשבוני כמויות לכולם.' },
    { icon: 'chart', title: 'דוחות וסטטיסטיקות', desc: 'מגמות, ממוצעים וסיכומים שבועיים.' },
    { icon: 'trophy', title: 'ימים לניצחון', desc: 'אתגר התמדה עם רצפים והישגים.' },
    { icon: 'bell', title: 'תזכורות חכמות', desc: 'לפי השגרה שלך, עם שעות שקטות ושבת.' },
    { icon: 'list', title: 'ארוחות שמורות ללא הגבלה', desc: 'שמירה ושימוש חוזר בלחיצה.' },
  ],
];

const BASIC = ['יומן תזונה וספירת קלוריות', 'מאגר מוצרים, ברקוד והוספת ארוחות', 'הזנה ידנית של קלוריות וערכים', 'עריכה, מחיקה והיסטוריה', 'מחשבון ערכים ומנות'];
const PREMIUM = ['כל מה שב-Basic', 'תוכניות תזונה ואימונים', 'תכנון שבועי, שישי-שבת ומסעדה', 'תזכורות, דוחות, גרפים ומחשבונים מתקדמים'];
const TABLE: [string, string, string][] = [
  ['יומן יומי והזנה ידנית', '✓', '✓'], ['חיפוש מוצרים', '✓', '✓'], ['היסטוריה ומוצרים אחרונים', '✓', '✓'], ['סיכום בסיסי', '✓', '✓'],
  ['הוספת קלוריות (מבוגרים)', '✓', '✓'], ['סריקת ברקוד', '✓', '✓'], ['זיהוי מזון בתמונה (AI)', '—', 'בחיבור'], ['תוכנית תזונה ואימונים', '—', '✓'],
  ['מצב מסעדה ושישי-שבת', '—', '✓'], ['דוחות, גרפים והיסטוריית מדדים', '—', '✓'], ['מחשבוני BMI/BMR/TDEE', '—', '✓'], ['תזכורות מותאמות', '—', '✓'], ['תכנון שבועי', '—', '✓'], ['ארוחות שמורות', 'עד 5', 'ללא הגבלה'],
];

/**
 * Premium sell screen. No payment: "upgrade" shows the full WhatsApp message, opens WhatsApp and moves the account to
 * PREMIUM_PENDING. Real activation = admin approval or a one-time code (the app cannot verify a WhatsApp message was sent).
 */
export default function Premium() {
  const name = useApp((s) => s.profile.name);
  const prem = useApp((s) => s.premium ?? defaultPremium);
  const requestPremium = useApp((s) => s.requestPremium);
  const redeem = useApp((s) => s.redeemActivationCode);
  const status = effectiveStatus(prem);
  const [confirm, setConfirm] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState('');
  const message = buildRequestMessage(name);
  const sendRequest = async () => {
    haptic.success();
    setConfirm(false);
    try {
      await Linking.openURL(whatsappUrl(message));
      requestPremium(message);
      if (supabase && useApp.getState().session?.mode === 'supabase') supabase.rpc('pinto_request_premium').then(() => {}, () => {});
      toast('הבקשה סומנה כממתינה לאישור');
    } catch {
      toast('לא ניתן לפתוח את WhatsApp במכשיר הזה');
    }
  };
  const submitCode = async () => {
    // signed in → the server checks the code and records Premium for the account (all devices)
    if (supabase && useApp.getState().session?.mode === 'supabase') {
      const { data, error } = await supabase.rpc('pinto_redeem_code', { code });
      if (!error && data === 'ok') { await syncEntitlement().catch(() => {}); haptic.success(); setCodeOpen(false); setCode(''); return toast('Premium הופעל'); }
      if (!error && data === 'invalid') return toast('קוד לא תקין');
    }
    const r = redeem(code);
    if (r.ok) { haptic.success(); setCodeOpen(false); setCode(''); toast('Premium הופעל'); }
    else toast(r.reason === 'used' ? 'הקוד כבר נוצל' : 'קוד לא תקין');
  };
  const insets = useSafeAreaInsets();
  const w = useScreenWidth();
  const reduce = useReducedMotion();
  const [info, setInfo] = useState<Feature | null>(null);
  const [compare, setCompare] = useState(false);

  return (
    <View style={styles.root}>
      <View style={[styles.inner, { width: w }]}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
          {/* hero */}
          <View style={{ paddingTop: insets.top + 10, minHeight: 330 + insets.top }}>
            <LinearGradient colors={['rgba(201,82,10,0.55)', 'rgba(120,40,0,0.18)', 'rgba(8,5,3,0)']} start={{ x: 0.3, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
            <Animated.View entering={reduce ? undefined : FadeIn.duration(700)} style={[styles.art, { top: insets.top + 50 }]} pointerEvents="none">
              <Svg width={260} height={260} style={{ position: 'absolute' }}>
                <Defs>
                  <RadialGradient id="pg" cx="0.5" cy="0.5" r="0.5">
                    <Stop offset="0" stopColor={colors.accent} stopOpacity="0.45" />
                    <Stop offset="1" stopColor={colors.accent} stopOpacity="0" />
                  </RadialGradient>
                </Defs>
                <Circle cx={130} cy={130} r={130} fill="url(#pg)" />
              </Svg>
              <Image source={MUSCLE_ART.shoulders} style={{ width: 230, height: 230 }} contentFit="contain" accessibilityIgnoresInvertColors />
            </Animated.View>
            <View style={styles.topRow}>
              <Logo />
              <IconButton icon="close" label="סגירה" onPress={() => goBack()} size={44} />
            </View>
            <Animated.View entering={reduce ? undefined : FadeInDown.delay(120).duration(500)} style={styles.heroText}>
              <Icon name="crown" size={42} color={colors.accent} />
              <Text style={styles.kicker}>MIZRAHI FITNESS</Text>
              <Text style={styles.title}>Premium</Text>
              <Text style={styles.sub}>הגרסה המלאה לשגרה,{'\n'}למעקב ולהתקדמות רצינית.</Text>
            </Animated.View>
          </View>

          <View style={{ paddingHorizontal: space.md }}>
            {/* features grid */}
            <View style={styles.grid}>
              {PAGES.flat().map((f) => (
                <Tap key={f.title} onPress={() => setInfo(f)} label={f.title} style={styles.cellWrap}>
                  <View style={styles.cell}>
                    <Icon name={f.icon} size={30} color={colors.accent} />
                    <Text style={styles.cellText} numberOfLines={2}>{f.title}</Text>
                  </View>
                </Tap>
              ))}
            </View>

            {/* CTA */}
            {status === 'PREMIUM_ACTIVE' ? (
              <View style={[styles.cta, { backgroundColor: 'rgba(40,20,8,0.95)', marginTop: space.xl }]}>
                <Icon name="crown" size={24} color={colors.accent} />
                <Text style={styles.ctaText}>Premium פעיל{prem.expiresAt ? ` עד ${prem.expiresAt.split('-').reverse().join('/')}` : ''}</Text>
              </View>
            ) : (
              <>
                <Tap onPress={() => { haptic.tap(); setConfirm(true); }} label={status === 'PREMIUM_PENDING' ? 'שלח בקשה שוב ב-WhatsApp' : 'רכישת Premium ב-WhatsApp'} style={{ marginTop: space.xl }}>
                  <View style={styles.cta}>
                    <LinearGradient colors={[colors.accentLight, colors.accent, colors.emberMid]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
                    <Icon name="chevron" size={22} color="#fff" strokeWidth={2.2} />
                    <Text style={styles.ctaText}>{status === 'PREMIUM_PENDING' ? 'שלח בקשה שוב' : 'רכישת Premium'}</Text>
                    <Icon name="crown" size={24} color="#fff" />
                  </View>
                </Tap>
                {status === 'PREMIUM_PENDING' ? (
                  <Text style={styles.soonNote}>הבקשה ממתינה לאישור. אחרי שההודעה תתקבל יישלח אליך קוד הפעלה ב-WhatsApp – מזינים אותו כאן ב״יש לי קוד הפעלה״. פתיחת WhatsApp לבדה לא מפעילה Premium.</Text>
                ) : (
                  <Text style={styles.soonNote}>הרכישה מתבצעת בהודעת WhatsApp · אין חיוב אוטומטי</Text>
                )}
                <Button title="יש לי קוד הפעלה" variant="soft" style={{ marginTop: space.md }} onPress={() => setCodeOpen(true)} />
              </>
            )}

            <Tap onPress={() => setCompare(!compare)} label="השוואת תוכניות" style={{ marginTop: space.lg, alignSelf: 'center' }}>
              <View style={{ alignItems: 'center' }}>
                <Text style={styles.compareLabel}>השווה תוכניות</Text>
                <View style={{ transform: [{ rotate: compare ? '90deg' : '-90deg' }] }}><Icon name="chevron" size={18} color={colors.text2} /></View>
              </View>
            </Tap>

            <Row gap={10} style={{ marginTop: space.md, alignItems: 'stretch' }}>
              <View style={[styles.plan, styles.planOn]}>
                <Row gap={8}><Icon name="crown" size={22} /><Text style={styles.planTitle}>Premium</Text></Row>
                {PREMIUM.map((x) => <Row key={x} gap={8} style={styles.planRow}><Icon name="check" size={16} /><Text style={styles.planItem}>{x}</Text></Row>)}
              </View>
              <View style={styles.plan}>
                <Text style={styles.planTitle}>Basic</Text>
                {BASIC.map((x) => <Row key={x} gap={8} style={styles.planRow}><Icon name="check" size={16} /><Text style={styles.planItem}>{x}</Text></Row>)}
                <Badge text="חינם" tone="muted" />
              </View>
            </Row>

            {compare && (
              <Animated.View entering={reduce ? undefined : FadeIn} style={styles.table}>
                <Row style={{ paddingBottom: 8 }}>
                  <Text style={[styles.th, { flex: 1.7 }]}>יכולת</Text><Text style={styles.th}>Basic</Text><Text style={styles.th}>Premium</Text>
                </Row>
                {TABLE.map(([a, b, c]) => (
                  <Row key={a} style={styles.tr}>
                    <Text style={[type.label, { color: colors.text, flex: 1.7 }]}>{a}</Text>
                    <Text style={[type.label, { color: b === '✓' ? colors.text : colors.text3, flex: 1, textAlign: 'center' }]}>{b}</Text>
                    <Text style={[type.label, { color: colors.accentLight, flex: 1, textAlign: 'center' }]}>{c}</Text>
                  </Row>
                ))}
              </Animated.View>
            )}

            <Button title="המשך בחינם" variant="ghost" style={{ marginTop: space.xl }} onPress={() => goBack()} />
            <T.Caption style={{ textAlign: 'center', marginTop: space.md }}>כל כלי הבסיס נשארים חינמיים. אין הבטחה לתוצאות. שירותי AI מסומנים ״בחיבור״ עד שיופעלו בפועל.</T.Caption>
            <T.Caption style={{ textAlign: 'center', marginTop: 4 }}>מערכת ההרשאות כרגע מקומית במכשיר – מנגנון בדיקה, לא מנגנון מסחרי מאובטח.</T.Caption>
          </View>
        </ScrollView>

        <Sheet visible={!!info} onClose={() => setInfo(null)} title={info?.title}>
          <T.Body style={{ textAlign: 'center' }}>{info?.desc}</T.Body>
          <Row style={{ justifyContent: 'center', marginTop: space.md }}><Badge text="Premium" /></Row>
        </Sheet>
        <Sheet visible={confirm} onClose={() => setConfirm(false)} title="בקשת הפעלת Premium">
          <T.Body style={{ textAlign: 'center' }}>שליחת ההודעה הבאה ב-WhatsApp היא בקשה להפעלת Premium. ההפעלה תתבצע לאחר אישור.</T.Body>
          <View style={styles.msg}><Text style={styles.msgText} selectable>{message}</Text></View>
          <T.Caption style={{ textAlign: 'center' }}>נפתח WhatsApp עם ההודעה מוכנה – צריך ללחוץ שם על שליחה.</T.Caption>
          <Button title="פתח WhatsApp ושלח בקשה" icon="chevron" style={{ marginTop: space.md }} onPress={sendRequest} />
          <Button title="ביטול" variant="ghost" onPress={() => setConfirm(false)} />
        </Sheet>
        <Sheet visible={codeOpen} onClose={() => setCodeOpen(false)} title="קוד הפעלה">
          <Field label="הקוד שקיבלת ב-WhatsApp" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} />
          <Button title="הפעל" disabled={code.trim().length < 6} onPress={submitCode} style={{ marginTop: space.md }} />
        </Sheet>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  msg: { marginVertical: space.md, padding: 14, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: colors.border },
  msgText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.text, textAlign: 'right' },
  root: { flex: 1, backgroundColor: colors.bgDeep, alignItems: 'center' },
  inner: { flex: 1, backgroundColor: '#080503', overflow: 'hidden' },
  topRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.lg },
  art: { position: 'absolute', left: -20, alignItems: 'center', justifyContent: 'center' },
  heroText: { marginTop: 34, paddingHorizontal: space.lg, alignItems: 'flex-start', gap: 4 },
  kicker: { fontFamily: fonts.medium, fontSize: 15, letterSpacing: 2, color: colors.text, marginTop: 8 },
  title: { fontFamily: fonts.bold, fontSize: 52, lineHeight: 58, color: colors.text, letterSpacing: -0.5 },
  sub: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: colors.text2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  cellWrap: { width: '33.333%', padding: 5 },
  cell: { height: 112, borderRadius: radius.md, backgroundColor: 'rgba(35,36,39,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 6 },
  cellText: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 18, color: colors.text, textAlign: 'center' },
  cta: { height: 62, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,220,190,0.5)' },
  ctaText: { fontFamily: fonts.bold, fontSize: 20, color: '#fff' },
  soonNote: { ...type.caption, color: colors.text3, textAlign: 'center', marginTop: 8 },
  compareLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.text2, textAlign: 'center' },
  plan: { flex: 1, padding: 16, borderRadius: radius.lg, backgroundColor: 'rgba(35,36,39,0.95)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', gap: 6 },
  planOn: { borderColor: colors.accent, borderWidth: 1.5, backgroundColor: 'rgba(40,20,8,0.95)' },
  planTitle: { fontFamily: fonts.bold, fontSize: 21, color: colors.text, marginBottom: 6 },
  planRow: { alignItems: 'flex-start' },
  planItem: { fontFamily: fonts.regular, fontSize: 13.5, color: colors.text, flex: 1 },
  table: { marginTop: space.md, padding: 14, borderRadius: radius.lg, backgroundColor: 'rgba(35,36,39,0.95)', borderWidth: 1, borderColor: colors.border },
  th: { ...type.caption, color: colors.text3, flex: 1, textAlign: 'center' },
  tr: { paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
