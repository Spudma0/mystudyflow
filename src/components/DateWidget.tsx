import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radii, spacing } from '../theme/theme';
import { useBaseTheme } from '../theme/useBaseTheme';
import { useNow } from '../lib/useNow';

/** Checked every minute — cheap, and it means midnight rolls the date over. */
const MINUTE = 60 * 1000;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "st", "nd", "rd" or "th" for a day of the month.
 *
 * The teens are the exception that catches everyone out: 11, 12 and 13 take
 * "th" even though they end in 1, 2 and 3.
 */
function ordinal(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th';
}

/**
 * Today's date.
 *
 * Built to be small: a rounded badge naming the day and month, and the date
 * itself set large and tightly tracked, the way the headline figures in the
 * stats panels are. The old full-bleed banner needed a card's worth of width
 * to look deliberate, and stretched into a letterbox at any other size.
 *
 * `compact` lays the same two pieces out side by side, for the hero rail.
 */
export function DateWidget({ compact = false }: { compact?: boolean }) {
  const t = useBaseTheme();
  const now = useNow(MINUTE);
  const day = now.getDate();
  const when = `${WEEKDAYS[now.getDay()]} · ${MONTHS[now.getMonth()]}`;

  const number = (
    <Text
      style={[compact ? styles.dayCompact : styles.day, { color: t.onTile }]}
      numberOfLines={1}
      allowFontScaling={false}
    >
      {day}
      <Text style={compact ? styles.suffixCompact : styles.suffix}>{ordinal(day)}</Text>
    </Text>
  );

  if (compact) {
    return (
      <View style={styles.compactRow}>
        {number}
        <Text style={[styles.compactWhen, { color: t.onTileMuted }]} numberOfLines={1}>
          {when}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: t.cardScrim }]}>
      {/* A rounded badge rather than a full-width bar: it keeps its shape
          whatever the tile does, and reads as part of the tile rather than a
          stripe painted across the top of it. */}
      <View style={[styles.badge, { backgroundColor: t.accent }]}>
        <Text style={[styles.badgeText, { color: t.onAccent }]} numberOfLines={1}>
          {when}
        </Text>
      </View>
      {number}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    minHeight: 118,
  },
  badge: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  badgeText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  // Tight tracking is what makes the figure read as a single round shape
  // rather than two digits standing next to each other.
  day: { fontSize: 42, lineHeight: 46, fontWeight: '800', letterSpacing: -1.5 },
  suffix: { fontSize: 16, fontWeight: '800', letterSpacing: 0 },
  compactRow: { flex: 1, justifyContent: 'center' },
  dayCompact: { fontSize: 28, fontWeight: '800', letterSpacing: -1 },
  suffixCompact: { fontSize: 13, fontWeight: '800', letterSpacing: 0 },
  compactWhen: { fontSize: 11.5, fontWeight: '700', marginTop: 1 },
});
