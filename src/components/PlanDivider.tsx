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
 * rebuilt, so the seam is drawn as a wave instead: the path carries on, but
 * something changed here. Amber rather than the subject's accent, because it
 * is a marker about the plan rather than part of it.
 */

/** Height of the band the wave is drawn in. */
/**
 * The air the wave wants on each side: enough to sit midway between the track
 * that stops above it and the first tile of the plan below, rather than close
 * under one lesson and a long way off the next.
 */
const GAP = 72;
/** How far the track above overhangs the map it belongs to, into this gap. */
const TRACK_OVERHANG = 11;
/**
 * What already stands between the wave and that first tile — the heading and
 * summary of the plan it introduces, and the map's own top padding. Measured
 * with both on one line, which is what the chip's own truncation gives them.
 */
const BELOW_CONTENT = 65;

const GAP_ABOVE = GAP + TRACK_OVERHANG;
const GAP_BELOW = GAP - BELOW_CONTENT;

const BAND = 12;
/** One full crest and trough, in the same units as the band's height. */
const WAVE = 16;
/** The wave is drawn across a fixed viewBox and stretched to the real width. */
const SPAN = 600;

function wave(): string {
  const mid = BAND / 2;
  // A quadratic's curve reaches half its control point, so the control sits at
  // twice the amplitude for the crest to land where it should.
  const reach = (BAND / 2 - 2) * 2;
  const half = WAVE / 2;
  let d = `M0 ${mid}`;
  let up = true;
  for (let x = 0; x < SPAN; x += half) {
    d += ` Q${x + half / 2} ${up ? mid - reach : mid + reach} ${x + half} ${mid}`;
    up = !up;
  }
  return d;
}

export function PlanDivider({ label, date }: { label: string; date?: number }) {
  const t = useBaseTheme();
  // The path never changes, but building it is a loop — no need to re-run it
  // on every theme read or re-render.
  const d = useMemo(wave, []);

  const when = date
    ? new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    : null;

  return (
    <View style={styles.wrap} accessibilityRole="header">
      <View style={styles.band}>
        <Svg width="100%" height={BAND} viewBox={`0 0 ${SPAN} ${BAND}`} preserveAspectRatio="none">
          <Path d={d} stroke={colors.amber} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        </Svg>
      </View>

      {/* Sat on the line rather than beside it, so the wave reads as one
          continuous thing passing behind the label. The backing is the page's
          own colour, which opens a gap in the wave rather than drawing a box. */}
      <View style={[styles.chip, { backgroundColor: t.base }]}>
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
    // Uneven on purpose. The track above overhangs the map it belongs to,
    // ending partway into this gap, while below the wave the gap starts at
    // the plan's heading. Equal margins would put the wave off centre
    // between the two; these are the numbers that make it look halfway.
    marginTop: GAP_ABOVE,
    marginBottom: GAP_BELOW,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 30,
  },
  band: { position: 'absolute', left: 0, right: 0, height: BAND },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    maxWidth: '86%',
  },
  chipText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  chipDate: { fontSize: 11, fontWeight: '700' },
});
