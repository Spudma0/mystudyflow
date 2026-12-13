import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radii, spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { withAlpha } from '../../store/useThemeStore';
import { useSubjectDataStore } from '../../store/useSubjectDataStore';
import { weekBars } from '../../lib/studyStats';

/** The band the bars are drawn in, matching the checklist panel beside it. */
const BAND = 104;
const DAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function hm(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return `${h}H ${String(m).padStart(2, '0')}M`;
}

/**
 * This week's study time at a glance, beside the check list.
 *
 * Deliberately not the stacked chart further down the screen: no axis, no
 * legend, no subject breakdown — just the shape of the week, for someone
 * scanning rather than studying the numbers. Days still to come are drawn
 * faint, so an empty Friday on a Tuesday does not read as a day missed.
 */
export function TabletWeekBars() {
  const bySubject = useSubjectDataStore((s) => s.bySubject);

  const t = useBaseTheme();
  const { bars, total } = useMemo(() => {
    const days = weekBars(bySubject, () => t.accent);
    return { bars: days, total: days.reduce((sum, d) => sum + d.total, 0) };
  }, [bySubject, t.accent]);

  const peak = Math.max(...bars.map((b) => b.total), 1);
  const todayKey = new Date().toDateString();
  let past = true;

  return (
    <View style={[styles.panel, { backgroundColor: t.cardScrim, borderColor: t.cardBorder }]}>
      <Text style={[styles.head, { color: t.muted }]}>THIS WEEK · {hm(total)}</Text>

      <View style={styles.row}>
        {bars.map((bar, i) => {
          const isToday = bar.date.toDateString() === todayKey;
          // Everything up to and including today has happened; the rest has not.
          const elapsed = past;
          if (isToday) past = false;
          return (
            <View key={i} style={styles.col}>
              <View
                style={[
                  styles.bar,
                  {
                    // A day with nothing logged still shows a sliver, so the
                    // column reads as empty rather than missing.
                    height: Math.max(3, (bar.total / peak) * (BAND - 26)),
                    backgroundColor: elapsed ? t.accent : withAlpha(t.accent, 0.4),
                  },
                ]}
              />
              <Text style={[styles.label, { color: isToday ? t.onCard : t.onCardMuted }]}>
                {DAY_INITIALS[i]}
              </Text>
            </View>
          );
        })}
      </View>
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
  head: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.1 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 11, height: BAND, marginTop: 4 },
  col: { flex: 1, alignItems: 'center' },
  bar: { width: '100%', borderRadius: 6, marginBottom: 8 },
  label: { fontSize: 11.5, fontWeight: '800' },
});
