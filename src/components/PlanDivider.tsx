import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, spacing } from '../theme/theme';
import { useBaseTheme } from '../theme/useBaseTheme';
import { withAlpha } from '../store/useThemeStore';

/**
 * The seam between one plan and the next.
 *
 * A straight rule would read as a section break — the end of one thing and the
 * start of another. The route through a subject does not end when the plan is
 * rebuilt, so the seam is drawn as a torn edge instead: the path carries on,
 * but something changed here. Amber rather than the subject's accent, because
 * it is a marker about the plan rather than part of it.
 */

/** Height of the zigzag band. The teeth are drawn to fill it. */
const BAND = 14;
/** Width of one tooth, in the same units as the band's height. */
const TOOTH = 12;
/** Teeth are drawn across a fixed viewBox and stretched to the real width. */
const SPAN = 600;

function zigzag(): string {
  const mid = BAND / 2;
  const rise = BAND / 2 - 1.5;
  let d = `M0 ${mid}`;
  for (let x = 0; x < SPAN; x += TOOTH) {
    d += ` L${x + TOOTH / 2} ${mid - rise} L${x + TOOTH} ${mid + rise}`;
  }
  return d;
}

export function PlanDivider({ label, date }: { label: string; date?: number }) {
  const t = useBaseTheme();
  // The path never changes, but building it is a loop — no need to re-run it
  // on every theme read or re-render.
  const d = useMemo(zigzag, []);

  const when = date
    ? new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    : null;

  return (
    <View style={styles.wrap} accessibilityRole="header">
      <View style={styles.band}>
        <Svg width="100%" height={BAND} viewBox={`0 0 ${SPAN} ${BAND}`} preserveAspectRatio="none">
          <Path d={d} stroke={colors.amber} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
        </Svg>
      </View>

      {/* Sat on the line rather than beside it, so the torn edge reads as one
          continuous thing passing behind the label. */}
      <View style={[styles.chip, { backgroundColor: t.base, borderColor: withAlpha(colors.amber, 0.5) }]}>
        <Text style={[styles.chipText, { color: colors.amber }]} numberOfLines={1}>
          {label}
        </Text>
        {!!when && <Text style={[styles.chipDate, { color: withAlpha(colors.amber, 0.75) }]}>{when}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginVertical: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 30,
  },
  band: { position: 'absolute', left: 0, right: 0, height: BAND },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    maxWidth: '86%',
  },
  chipText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  chipDate: { fontSize: 11, fontWeight: '700' },
});
