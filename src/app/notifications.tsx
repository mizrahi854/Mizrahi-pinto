import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, ListItem, Empty, T, Section, Row, Chip, Button, Badge, toast } from '@/components/ui';
import { useApp, defaultNotifState } from '@/store/useApp';
import { useInbox } from '@/lib/inbox';
import { addDays, dateKey, DAY_SHORT } from '@/lib/dates';
import { space } from '@/theme/tokens';

/**
 * Notification center – generated from real app state (no fake messages).
 * New / previous / upcoming reminders / system. Read, mark-all-read, delete, snooze, open the relevant screen.
 */
export default function Notifications() {
  const items = useInbox();
  const st = useApp((s) => s.notifState ?? defaultNotifState);
  const { markNotifsRead, dismissNotif, snoozeNotif, recordNotifHistory } = useApp();
  const prefs = useApp((s) => s.notifPrefs);
  const reminders = useApp((s) => s.reminders);
  const perm = useApp((s) => s.notifPerm);
  const markSeen = useApp((s) => s.markNotificationsSeen);
  const [tab, setTab] = useState<'now' | 'past' | 'future'>('now');

  // everything shown here is remembered so it is still listed as "previous" later
  useEffect(() => { markSeen(); recordNotifHistory(items.map((i) => ({ id: i.id, cat: i.cat, title: i.title, sub: i.sub, href: i.href, at: Date.now() }))); }, [items, markSeen, recordNotifHistory]);

  const fresh = items.filter((i) => !st.read[i.id]);
  const read = items.filter((i) => st.read[i.id]);
  const liveIds = useMemo(() => new Set(items.map((i) => i.id)), [items]);
  const past = st.history.filter((h) => !liveIds.has(h.id) && !st.dismissed[h.id]);
  const future = useMemo(() => {
    const wd = new Date().getDay();
    const today = dateKey();
    return reminders.filter((r) => r.enabled).flatMap((r) => r.days.map((d) => ({ r, d, dist: (d - wd + 7) % 7 }))).sort((a, b) => a.dist - b.dist || a.r.time.localeCompare(b.r.time)).slice(0, 12).map((x) => ({ ...x, when: x.dist === 0 ? 'היום' : x.dist === 1 ? 'מחר' : `יום ${DAY_SHORT[x.d]}׳`, date: addDays(today, x.dist) }));
  }, [reminders]);

  const open = (id: string, href: any) => { markNotifsRead([id]); router.push(href); };

  return (
    <Screen title="מרכז התראות">
      <Row style={{ marginBottom: space.sm }}>
        <Chip label={`חדשות${fresh.length ? ` (${fresh.length})` : ''}`} active={tab === 'now'} onPress={() => setTab('now')} />
        <Chip label="קודמות" active={tab === 'past'} onPress={() => setTab('past')} />
        <Chip label="תזכורות עתידיות" active={tab === 'future'} onPress={() => setTab('future')} />
      </Row>

      {tab === 'now' && (
        items.length === 0 ? <Empty icon="bell" title="הכל מעודכן" text="אין כרגע משהו שדורש תשומת לב." /> : (
          <>
            {fresh.length > 0 && (
              <Section title="חדשות" style={{ marginTop: 0 }} action="סמן הכול כנקרא" onAction={() => { markNotifsRead(items.map((i) => i.id)); toast('הכול סומן כנקרא'); }}>
                {fresh.map((i) => (
                  <View key={i.id}>
                    <ListItem icon={i.icon} title={i.title} subtitle={i.sub} onPress={() => open(i.id, i.href)} right={<Badge text="חדש" />} />
                    <Row style={{ marginBottom: 6 }}>
                      <Chip label="נקראה" onPress={() => markNotifsRead([i.id])} />
                      <Chip label={`דחה (${prefs?.snoozeMin ?? 60} דק׳)`} onPress={() => { snoozeNotif(i.id, (prefs?.snoozeMin ?? 60) * 60000); toast('נדחתה'); }} />
                      <Chip label="מחיקה" onPress={() => { dismissNotif(i.id); toast('נמחקה'); }} />
                    </Row>
                  </View>
                ))}
              </Section>
            )}
            {read.length > 0 && (
              <Section title="נקראו" style={fresh.length ? undefined : { marginTop: 0 }}>
                {read.map((i) => <ListItem key={i.id} icon={i.icon} title={i.title} subtitle={i.sub} onPress={() => open(i.id, i.href)} right={<Chip label="מחיקה" onPress={() => dismissNotif(i.id)} />} />)}
              </Section>
            )}
          </>
        )
      )}

      {tab === 'past' && (past.length === 0 ? <Empty icon="clock" title="אין התראות קודמות" text="התראות שכבר עברו יופיעו כאן." /> : (
        <Section title="קודמות" style={{ marginTop: 0 }}>
          {past.slice(0, 40).map((h) => <ListItem key={h.id} icon="bell" title={h.title} subtitle={`${h.sub} · ${new Date(h.at).toLocaleDateString('he-IL')}`} onPress={() => router.push(h.href)} right={<Chip label="מחיקה" onPress={() => dismissNotif(h.id)} />} />)}
        </Section>
      ))}

      {tab === 'future' && (future.length === 0 ? <Empty icon="alarm" title="אין תזכורות עתידיות" text="אפשר להגדיר תזכורות בהגדרות ההתראות." action="לתזכורות" onAction={() => router.push('/alarm')} /> : (
        <Section title="בקרוב" style={{ marginTop: 0 }}>
          {future.map((f) => <ListItem key={`${f.r.id}-${f.d}`} icon="alarm" title={f.r.title} subtitle={`${f.when} · ${f.r.time}`} onPress={() => router.push('/alarm')} />)}
        </Section>
      ))}

      <Section title="הודעות מערכת">
        <ListItem icon="settings" title="ההתראות שלי" subtitle="קטגוריות, מצבים, שעות שקטות ושבת" onPress={() => router.push('/notif-settings')} />
        {perm?.status === 'denied' && <ListItem icon="bell" title="התראות מערכת כבויות" subtitle="ההתראות מופיעות כאן בתוך האפליקציה. אפשר להפעיל בהגדרות" onPress={() => router.push('/notif-settings')} />}
      </Section>
      <Button title="סמן הכול כנקרא" variant="ghost" onPress={() => { markNotifsRead(items.map((i) => i.id)); toast('הכול סומן כנקרא'); }} style={{ marginTop: space.md }} />
      <T.Caption style={{ textAlign: 'center', marginTop: 12 }}>ההודעות כאן מבוססות על הנתונים שלך בלבד.</T.Caption>
    </Screen>
  );
}
