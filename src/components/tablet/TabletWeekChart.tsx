import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { DayBar } from '../../lib/studyStats';

const CHART_H = 196;
const DAY_LABELS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

/** A round number of hours at or above the busiest day, for the top gridline. */
function niceCeilingHours(maxSeconds: number): number {
  const hours = maxSeconds / 3600;
  if (hours <= 1) return 1;
  if (hours <= 2) return 2;
  if (hours <= 3) return 3;
  if (hours <= 4) return 4;
  if (hours <= 6) return 6;
  if (hours <= 8) return 8;
  return Math.ceil(hours / 4) * 4;
}

/**
 * The week's study time as stacked bars — one column per day, split by subject.
 * Stacking is what the iPad's width buys: the same total, but you can see the
 * mix that made it.
 */
export function TabletWeekChart({ bars, todayIndex }: { bars: DayBar[]; todayIndex: number }) {
  const t = useBaseTheme();
  const maxSeconds = Math.max(...bars.map((b) => b.total), 1);
  const ceilingHours = niceCeilingHours(maxSeconds);
  const ceilingSeconds = ceilingHours * 3600;

  // Four gridlines, top down. Below an hour the divisions are labelled in
  // minutes — "0.3h" is not a quantity anyone thinks in.
  const lines = [1, 0.75, 0.5, 0.25, 0].map((frac) => {
    const seconds = ceilingSeconds * frac;
    if (frac === 0) return { frac, label: '0' };
    if (seconds < 3600) return { frac, label: `${Math.round(seconds / 60)}m` };
    const hours = seconds / 3600;
    return { frac, label: `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h` };
  });

  return (
    <View>
      <View style={styles.plot}>
        <View style={styles.gutter}>
          {lines.map((l) => (
            <Text
              key={l.frac}
              style={[
                styles.yLabel,
                { color: t.muted, top: CHART_H * (1 - l.frac) - 7 },
              ]}
            >
              {l.label}
            </Text>
          ))}
        </View>

        <View style={styles.plotBody}>
          {lines.map((l) => (
            <View
              key={l.frac}
              style={[styles.gridLine, { backgroundColor: t.cardBorder, top: CHART_H * (1 - l.frac) }]}
            />
          ))}

          <View style={styles.columns}>
            {bars.map((bar, i) => (
              <View key={i} style={styles.column}>
                {bar.slices.map((slice, j) => {
                  const h = (slice.seconds / ceilingSeconds) * CHART_H;
                  return (
                    <View
                      key={slice.subject}
                      style={[
                        styles.slice,
                        {
                          height: Math.max(h, slice.seconds > 0 ? 3 : 0),
                          backgroundColor: slice.color,
                        },
                        j === 0 && styles.sliceTop,
                        j === bar.slices.length - 1 && styles.sliceBottom,
                      ]}
                    />
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.xAxis}>
        {DAY_LABELS.map((d, i) => (
          <Text
            key={d}
            style={[styles.xLabel, { color: i === todayIndex ? t.text : t.muted }]}
          >
            {d}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { flexDirection: 'row' },
  gutter: { width: 34, height: CHART_H },
  yLabel: { position: 'absolute', right: spacing.sm, fontSize: 11, fontWeight: '800' },
  plotBody: { flex: 1, height: CHART_H },
  gridLine: { position: 'absolute', left: 0, right: 0, height: 1 },
  columns: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
  },
  column: { flex: 1, justifyContent: 'flex-end', overflow: 'hidden' },
  slice: { width: '100%' },
  sliceTop: { borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  sliceBottom: { borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  xAxis: { flexDirection: 'row', gap: spacing.md, marginLeft: 34, marginTop: spacing.sm },
  xLabel: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '800' },
});
