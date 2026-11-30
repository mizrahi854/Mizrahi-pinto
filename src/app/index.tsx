import React, { useEffect } from 'react';
import { View, StyleSheet, Text, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useApp } from '@/store/useApp';
import { Image } from 'expo-image';
import { LogoMark, useScreenWidth } from '@/components/Brand';
import { colors, fonts } from '@/theme/tokens';

/** 01 Splash – approved mockup: ember field, athlete striding behind frosted glass, white M mark */
export default function Splash() {
  const hydrated = useApp((s) => s.hydrated);
  const session = useApp((s) => s.session);
  const onboarded = useApp((s) => s.onboarded);
  const w = useScreenWidth();
  const { height } = useWindowDimensions();

  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      if (!session) router.replace('/welcome');
      else if (!onboarded) router.replace('/onboarding');
      else router.replace('/(tabs)');
    }, 2400); // long enough to actually see the brand frame
    return () => clearTimeout(t);
  }, [hydrated, session, onboarded]);

  return (
    <View style={styles.root}>
      <View style={[styles.inner, { width: w }]}>
        <Image source={require('../../assets/brand/splash-bg.jpg')} style={[StyleSheet.absoluteFill, { height }]} contentFit="cover" priority="high" transition={0} accessible={false} />
        <View style={styles.center} accessible accessibilityLabel="MIZRAHI FITNESS">
          <Animated.View entering={FadeIn.duration(350)}>
            <LogoMark size={128} />
          </Animated.View>
          <Animated.View entering={FadeIn.delay(120).duration(450)} style={{ alignItems: 'center', marginTop: 16 }}>
            <Text style={styles.word}>MIZRAHI</Text>
            <Text style={styles.word}>FITNESS</Text>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep, alignItems: 'center' },
  inner: { flex: 1, overflow: 'hidden', backgroundColor: '#8A2B03' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: fonts.bold, fontSize: 36, letterSpacing: 2.5, color: '#fff', lineHeight: 40, textShadowColor: 'rgba(40,10,0,0.35)', textShadowRadius: 12 },
});
