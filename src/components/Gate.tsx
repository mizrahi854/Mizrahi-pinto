import React, { ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Button, T, Row } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useApp } from '@/store/useApp';
import { can, effectiveStatus, FEATURE_INFO, defaultPremium, type Feature } from '@/lib/premium';
import { space } from '@/theme/tokens';

/** Permission check for a feature (re-evaluates on status/expiry change). */
export function useCan(feature: Feature) {
  const p = useApp((s) => s.premium ?? defaultPremium);
  return can(p, feature);
}
export const usePremiumStatus = () => effectiveStatus(useApp((s) => s.premium ?? defaultPremium));

/**
 * Wraps a Premium screen. The content is not rendered at all without permission (not just hidden buttons).
 * `bare` renders the upsell without its own header – for use inside tabs.
 */
export function Gate({ feature, children, back = true }: { feature: Feature; children: ReactNode; back?: boolean }) {
  const ok = useCan(feature);
  const status = usePremiumStatus();
  if (ok) return <>{children}</>;
  const info = FEATURE_INFO[feature];
  return (
    <Screen title={info.title} back={back}>
      <View style={{ alignItems: 'center', marginTop: space.xl, gap: space.md }}>
        <Icon name="crown" size={52} />
        <T.Title style={{ textAlign: 'center' }}>{info.title}</T.Title>
        <T.Muted style={{ textAlign: 'center' }}>{info.desc}</T.Muted>
        <T.Body style={{ textAlign: 'center' }}>
          {status === 'PREMIUM_PENDING' ? 'הבקשה שלך ל-Premium ממתינה לאישור. ברגע שתאושר – הכול ייפתח כאן.' : 'התכונה הזו כלולה ב-Premium. התוכנית החינמית ממשיכה לעבוד במלואה.'}
        </T.Body>
        <Row style={{ marginTop: space.md }}>
          <Button title={status === 'PREMIUM_PENDING' ? 'מצב הבקשה' : 'פרטים על Premium'} onPress={() => router.push('/premium')} />
        </Row>
      </View>
    </Screen>
  );
}
