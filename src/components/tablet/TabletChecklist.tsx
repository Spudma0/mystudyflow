import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { withAlpha } from '../../store/useThemeStore';
import { useRemindersStore } from '../../store/useRemindersStore';
import { formatTimeOfDay } from '../../lib/date';
import { Reminder } from '../../types';
import { TickAway } from '../TickAway';
import { isReminderDone } from '../../lib/reminders';

/** As many as fit the panel beside the week's bars without it growing taller. */
const SHOWN = 3;


const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * When a reminder is due, in as few characters as possible.
 *
 * The time on its own for anything due today, because the day is obvious;
 * the weekday for the rest of this week; a date only once it is far enough
 * out that the weekday would be ambiguous. Anything already past its date
 * says so, and is marked so the panel can colour it.
 */
function dueLabel(reminder: Reminder, now: Date): { text: string; overdue: boolean } {
  if (reminder.repeating) {
    return { text: formatTimeOfDay(reminder.dueDate).toUpperCase(), overdue: false };
  }

  const due = new Date(reminder.dueDate);
  const days = Math.round(
    (new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86400000
  );
  const date = due.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).toUpperCase();

  if (days < 0) {
    // A day or two late reads better as "yesterday" than as a date; past that
    // the date itself says more than a count of days ever would.
    if (days === -1) return { text: 'YESTERDAY', overdue: true };
    if (days > -7) return { text: `${-days} DAYS AGO`, overdue: true };
    return { text: date, overdue: true };
  }
  if (days === 0) return { text: formatTimeOfDay(reminder.dueDate).toUpperCase(), overdue: false };
  if (days === 1) return { text: 'TOMORROW', overdue: false };
  if (days < 7) return { text: WEEKDAYS[due.getDay()], overdue: false };
  return { text: date, overdue: false };
}

function Due({ reminder, now, muted }: { reminder: Reminder; now: Date; muted: string }) {
  const { text, overdue } = dueLabel(reminder, now);
  return (
    <Text style={[styles.due, { color: overdue ? colors.danger : muted }]} numberOfLines={1}>
      {text}
    </Text>
  );
}

/**
 * One row, which animates itself out once ticked.
 *
 * The strike-through and the tick land immediately; TickAway handles the beat
 * before it leaves and tells us when to mark it done.
 */
function ChecklistItem({
  reminder,
  now,
  ticked,
  onTick,
  onGone,
}: {
  reminder: Reminder;
  now: Date;
  ticked: boolean;
  onTick: () => void;
  onGone: () => void;
}) {
  const t = useBaseTheme();
  const done = ticked || isReminderDone(reminder);

  return (
    <TickAway ticked={ticked} onGone={onGone}>
      <TouchableOpacity style={styles.item} activeOpacity={0.7} disabled={ticked} onPress={onTick}>
        <View
          style={[
            styles.box,
            { borderColor: withAlpha(t.onCard, 0.35) },
            done && { borderColor: t.accentLight },
          ]}
        >
          {done && <Ionicons name="checkmark" size={13} color={t.accentLight} />}
        </View>
        <Text
          style={[styles.title, { color: done ? t.onCardMuted : t.onCard }, done && styles.struck]}
          numberOfLines={1}
        >
          {reminder.title}
        </Text>
        <Due reminder={reminder} now={now} muted={t.onCardMuted} />
      </TouchableOpacity>
    </TickAway>
  );
}

/**
 * The next few things due, as a list that can actually be ticked off.
 *
 * This replaced the Upcoming Reminders section below the schedule: that one
 * restated the reminders tab without being able to do anything about them.
 */
export function TabletChecklist({ onSeeAll }: { onSeeAll?: () => void }) {
  const t = useBaseTheme();
  const getOpen = useRemindersStore((s) => s.getOpen);
  const toggleDone = useRemindersStore((s) => s.toggleDone);
  // Subscribing to the list is what re-renders this when one is ticked off —
  // `getUpcoming` is a stable function and would not trigger it on its own.
  useRemindersStore((s) => s.reminders);

  // Ids that have been ticked but are still playing their way off the list.
  // They stay in the list until the animation ends, because `getOpen` drops a
  // reminder the moment it is marked done.
  const [leaving, setLeaving] = useState<string[]>([]);

  const now = new Date();
  const upcoming = getOpen().slice(0, SHOWN);

  return (
    <View style={[styles.panel, { backgroundColor: t.cardScrim, borderColor: t.cardBorder }]}>
      <TouchableOpacity
        style={styles.headRow}
        onPress={onSeeAll}
        activeOpacity={onSeeAll ? 0.7 : 1}
        disabled={!onSeeAll}
      >
        <Text style={[styles.head, { color: t.muted }]}>CHECKLIST</Text>
        {!!onSeeAll && <Text style={[styles.seeAll, { color: t.muted }]}>See all</Text>}
      </TouchableOpacity>

      {upcoming.length === 0 ? (
        <Text style={[styles.empty, { color: t.muted }]}>Nothing due — you are all caught up.</Text>
      ) : (
        upcoming.map((reminder) => (
          <ChecklistItem
            key={reminder.id}
            reminder={reminder}
            now={now}
            ticked={leaving.includes(reminder.id)}
            onTick={() => setLeaving((ids) => [...ids, reminder.id])}
            onGone={() => {
              toggleDone(reminder.id);
              setLeaving((ids) => ids.filter((id) => id !== reminder.id));
            }}
          />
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
  struck: { textDecorationLine: 'line-through' },
  due: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.5 },
});
