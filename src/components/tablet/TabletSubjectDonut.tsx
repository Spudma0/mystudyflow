import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { SubjectTotal } from '../../lib/studyStats';

/**
 * Subject split as a ring. Each subject is one arc, drawn by giving the same
 * circle a dash the length of its share and pushing it round by everything
 * already drawn.
 */
export function TabletSubjectDonut({
  totals,
  size = 158,
  caption,
  centreLabel,
}: {
  totals: SubjectTotal[];
  size?: number;
  caption: string;
  centreLabel: string;
}) {
  const t = useBaseTheme();
  const stroke = Math.round(size * 0.21);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = totals.reduce((sum, x) => sum + x.seconds, 0);

  let offset = 0;
  const arcs = totals.map((x) => {
    const length = total > 0 ? (x.seconds / total) * circumference : 0;
    const arc = { name: x.name, color: x.color, length, offset };
    offset += length;
    return arc;
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={styles.fill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={t.cardBorder}
          strokeWidth={stroke}
          fill="none"
        />
        {arcs.map((arc) => (
          <Circle
            key={arc.name}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={arc.color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${arc.length} ${Math.max(0, circumference - arc.length)}`}
            strokeDashoffset={-arc.offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ))}
      </Svg>
      <View style={styles.centre}>
        <Text style={[styles.value, { color: t.onCard }]} numberOfLines={1}>
          {centreLabel}
        </Text>
        <Text style={[styles.caption, { color: t.onCardMuted }]} numberOfLines={1}>
          {caption}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  value: { fontSize: 26, fontWeight: '800', letterSpacing: -0.8 },
  caption: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginTop: 1 },
});
