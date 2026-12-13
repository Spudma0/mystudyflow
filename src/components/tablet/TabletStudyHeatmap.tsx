import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { HeatCell } from '../../lib/studyStats';
import { withAlpha } from '../../store/useThemeStore';

const GAP = 5;
const ROW_LABELS = ['MON', '', 'WED', '', 'FRI', '', ''];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Months of study at a glance — one square per day, darker the longer the day.
 * The thing a phone cannot show, and the reason this panel runs the full width.
 */
export function TabletStudyHeatmap({ columns }: { columns: HeatCell[][] }) {
  const t = useBaseTheme();
  const ramp = [
    t.cardBorder,
    withAlpha(t.accent, 0.3),
    withAlpha(t.accent, 0.55),
    withAlpha(t.accent, 0.78),
    t.accent,
  ];

  // A month label sits above the first column that starts a new month.
  const monthFor = columns.map((col, i) => {
    const month = col[0].date.getMonth();
    if (i === 0) return MONTHS[month];
    return columns[i - 1][0].date.getMonth() === month ? '' : MONTHS[month];
  });

  return (
    <View>
      <View style={styles.body}>
        <View style={styles.gutter}>
          {ROW_LABELS.map((label, i) => (
            <View key={i} style={styles.gutterCell}>
              <Text style={[styles.gutterText, { color: t.muted }]}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.grid}>
          {columns.map((col, i) => (
            <View key={i} style={styles.column}>
              {col.map((cell, j) => (
                <View key={j} style={[styles.cell, { backgroundColor: ramp[cell.level] }]} />
              ))}
            </View>
          ))}
        </View>
      </View>
      <View style={styles.months}>
        {monthFor.map((label, i) => (
          <Text key={i} style={[styles.monthText, { color: t.muted }]} numberOfLines={1}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** The Less → More key that explains the ramp. */
export function HeatmapScale() {
  const t = useBaseTheme();
  const ramp = [
    t.cardBorder,
    withAlpha(t.accent, 0.3),
    withAlpha(t.accent, 0.55),
    withAlpha(t.accent, 0.78),
    t.accent,
  ];
  return (
    <View style={styles.scale}>
      <Text style={[styles.scaleText, { color: t.muted }]}>Less</Text>
      {ramp.map((c, i) => (
        <View key={i} style={[styles.scaleSwatch, { backgroundColor: c }]} />
      ))}
      <Text style={[styles.scaleText, { color: t.muted }]}>More</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexDirection: 'row', gap: spacing.sm },
  gutter: { width: 32, gap: GAP },
  gutterCell: { flex: 1, aspectRatio: 1, justifyContent: 'center' },
  gutterText: { fontSize: 9.5, fontWeight: '800' },
  grid: { flex: 1, flexDirection: 'row', gap: GAP },
  column: { flex: 1, gap: GAP },
  cell: { width: '100%', aspectRatio: 1, borderRadius: 4 },
  months: { flexDirection: 'row', gap: GAP, marginLeft: 32 + spacing.sm, marginTop: 7 },
  monthText: { flex: 1, fontSize: 10, fontWeight: '800' },
  scale: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scaleText: { fontSize: 11, fontWeight: '700' },
  scaleSwatch: { width: 12, height: 12, borderRadius: 3 },
});
