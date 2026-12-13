import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radii, spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { withAlpha } from '../../store/useThemeStore';
import { useRemindersStore } from '../../store/useRemindersStore';
import { formatTimeOfDay } from '../../lib/date';
import { Reminder } from '../../types';

/** As many as fit the panel beside the week's bars without it growing taller. */
const SHOWN = 3;

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * When a reminder is due, in as few characters as possible.
 *
 * The time on its own for anything due today, because the day is obvious;
 * the weekday for the rest of this week; a date only once it is far enough
 * out that the weekday would be ambiguous.
 */
function dueLabel(reminder: Reminder, now: Date): string {
  if (reminder.repeating) return formatTimeOfDay(reminder.dueDate).toUpperCase();

  const due = new Date(reminder.dueDate);
  const days = Math.round(
    (new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86400000
  );
  if (days <= 0) return formatTimeOfDay(reminder.dueDate).toUpperCase();
  if (days === 1) return 'TOMORROW';
  if (days < 7) return WEEKDAYS[due.getDay()];
  return due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).toUpperCase();
}

/**
 * The next few things due, as a list that can actually be ticked off.
 *
 * This replaced the Upcoming Reminders section below the schedule: that one
 * restated the reminders tab without being able to do anything about them.
 */
export function TabletChecklist({ onSeeAll }: { onSeeAll?: () => void }) {
  const t = useBaseTheme();
  const getUpcoming = useRemindersStore((s) => s.getUpcoming);
  const toggleDone = useRemindersStore((s) => s.toggleDone);
  // Subscribing to the list is what re-renders this when one is ticked off —
  // `getUpcoming` is a stable function and would not trigger it on its own.
  useRemindersStore((s) => s.reminders);

  const now = new Date();
  const upcoming = getUpcoming().slice(0, SHOWN);

  return (
    <View style={[styles.panel, { backgroundColor: t.cardScrim, borderColor: t.cardBorder }]}>
      <TouchableOpacity
        style={styles.headRow}
        onPress={onSeeAll}
        activeOpacity={onSeeAll ? 0.7 : 1}
        disabled={!onSeeAll}
      >
        <Text style={[styles.head, { color: t.muted }]}>CHECK LIST</Text>
        {!!onSeeAll && <Text style={[styles.seeAll, { color: t.accentLight }]}>See all</Text>}
      </TouchableOpacity>

      {upcoming.length === 0 ? (
        <Text style={[styles.empty, { color: t.muted }]}>Nothing due — you are all caught up.</Text>
      ) : (
        upcoming.map((reminder) => (
          <TouchableOpacity
            key={reminder.id}
            style={styles.item}
            activeOpacity={0.7}
            onPress={() => toggleDone(reminder.id)}
          >
            <View style={[styles.box, { borderColor: withAlpha(t.onCard, 0.35) }]}>
              {!!reminder.done && <Ionicons name="checkmark" size={13} color={t.accentLight} />}
            </View>
            <Text style={[styles.title, { color: t.onCard }]} numberOfLines={1}>
              {reminder.title}
            </Text>
            <Text style={[styles.due, { color: t.onCardMuted }]} numberOfLines={1}>
              {dueLabel(reminder, now)}
            </Text>
          </TouchableOpacity>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  head: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.1 },
  seeAll: { fontSize: 12.5, fontWeight: '800' },
  empty: { fontSize: 13.5, fontWeight: '600', paddingVertical: spacing.lg },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 11 },
  box: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 15, fontWeight: '700' },
  due: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.5 },
});
