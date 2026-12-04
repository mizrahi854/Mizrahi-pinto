import React, { useState } from 'react';
import { Share } from 'react-native';
import { Screen, Section, ListItem, Row, T, Card, Chip, Button, Badge, toast, Stepper } from '@/components/ui';
import { DarkSwitch } from '@/components/glass';
import { useApp } from '@/store/useApp';
import { defaultPremium, effectiveStatus } from '@/lib/premium';
import { space } from '@/theme/tokens';

const STATUS_LABEL = { BASIC: 'BASIC', PREMIUM_PENDING: 'ממתין לאישור', PREMIUM_ACTIVE: 'PREMIUM פעיל' } as const;

/**
 * Premium administration – LOCAL test mechanism. There is no server, so anything here lives on this device and is
 * not a secure commercial entitlement system. A real deployment must move approval/codes to a server.
 */
export default function AdminPremium() {
  const prem = useApp((s) => s.premium ?? defaultPremium);
  const { activatePremium, revokePremium, setDevUnlock, createActivationCode, deleteActivationCode } = useApp();
  const [days, setDays] = useState(30);
  const [noExpiry, setNoExpiry] = useState(true);
  const status = effectiveStatus(prem);
  const d = noExpiry ? null : days;

  return (
    <Screen title="ניהול Premium (מקומי)">
      <Card style={{ gap: 8 }}>
        <T.Caption>מנגנון בדיקה מקומי בלבד: ללא שרת, ההרשאות נשמרות במכשיר הזה ואינן מאובטחות מסחרית.</T.Caption>
      </Card>

      <Section title="סטטוס">
        <ListItem icon="crown" title="סטטוס נוכחי" right={<Badge text={STATUS_LABEL[status]} tone={status === 'PREMIUM_ACTIVE' ? 'accent' : 'muted'} />} subtitle={prem.expiresAt ? `תוקף עד ${prem.expiresAt}` : prem.status === 'PREMIUM_ACTIVE' ? 'ללא תוקף' : undefined} />
        {prem.requestedAt != null && <ListItem icon="clock" title="בקשה אחרונה" subtitle={new Date(prem.requestedAt).toLocaleString('he-IL')} />}
        <Card style={{ gap: 10, marginTop: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>ללא תאריך תפוגה</T.Body><DarkSwitch value={noExpiry} onChange={setNoExpiry} label="ללא תאריך תפוגה" /></Row>
          {!noExpiry && <Row style={{ justifyContent: 'space-between' }}><T.Body>תוקף בימים</T.Body><Stepper label="ימי תוקף" value={days} step={1} min={1} max={730} unit="ימים" onChange={setDays} /></Row>}
          <Button title="אשר Premium" onPress={() => { activatePremium({ source: 'admin', days: d }); toast('Premium הופעל'); }} />
          <Button title="בטל Premium (חזרה ל-BASIC)" variant="soft" onPress={() => { revokePremium(); toast('חזרה ל-BASIC. הנתונים נשמרו.'); }} />
          <T.Caption>ביטול אינו מוחק נתונים – כל מה שנוצר נשמר וחוזר לפעול בהפעלה מחדש.</T.Caption>
        </Card>
      </Section>

      <Section title="מצב בדיקה מקומי">
        <Card style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}><T.Body>פתח את כל פיצ׳רי Premium למכשיר הזה</T.Body><DarkSwitch value={prem.devUnlock} onChange={setDevUnlock} label="מצב בדיקה" /></Row>
          <T.Caption>לבדיקות בלבד. לא משנה את הסטטוס האמיתי.</T.Caption>
        </Card>
      </Section>

      <Section title="קודי הפעלה חד-פעמיים">
        <Button title={noExpiry ? 'צור קוד (ללא תוקף)' : `צור קוד (${days} ימים)`} variant="soft" onPress={() => { const c = createActivationCode(d); toast(`נוצר ${c}`); }} />
        {prem.codes.length === 0 && <T.Caption style={{ marginTop: 8 }}>עוד אין קודים.</T.Caption>}
        {prem.codes.map((c) => (
          <ListItem key={c.code} icon="lock" title={c.code} subtitle={`${c.usedAt ? 'נוצל' : 'פנוי'} · ${c.days ? `${c.days} ימים` : 'ללא תוקף'}`}
            right={<Row gap={6}><Chip label="שיתוף" onPress={() => Share.share({ message: c.code }).catch(() => {})} /><Chip label="מחיקה" onPress={() => deleteActivationCode(c.code)} /></Row>} />
        ))}
      </Section>
    </Screen>
  );
}
