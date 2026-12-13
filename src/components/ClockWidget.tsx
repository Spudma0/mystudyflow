import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useBaseTheme } from '../theme/useBaseTheme';
import { useNow } from '../lib/useNow';
import { useWeather, weatherLook, skyEmoji } from '../lib/useWeather';

const MINUTE = 60 * 1000;

/**
 * The time of day under the current weather where the device is.
 *
 * `compact` puts the emoji beside the time instead of above it, for the hero
 * rail — the same two readings, laid out for a tile that is wide and short.
 */
export function ClockWidget({ compact = false }: { compact?: boolean }) {
  const t = useBaseTheme();
  const now = useNow(MINUTE);
  const weather = useWeather();

  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const look = weather ? weatherLook(weather.code, weather.isDay) : null;

  const emoji = (
    <Text
      style={compact ? styles.emojiCompact : styles.emoji}
      allowFontScaling={false}
    >
      {look ? look.emoji : skyEmoji(now.getHours())}
    </Text>
  );
  const conditions =
    weather && look ? (
      <Text
        style={[compact ? styles.conditionsCompact : styles.conditions, { color: t.onTileMuted }]}
        numberOfLines={1}
      >
        {weather.temperature}° {look.label}
      </Text>
    ) : null;

  if (compact) {
    return (
      <View style={styles.compactRow}>
        {emoji}
        <View style={styles.compactText}>
          <Text style={[styles.timeCompact, { color: t.onTile }]} numberOfLines={1}>
            {time}
          </Text>
          {conditions}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {emoji}
      <Text style={[styles.time, { color: t.onTile }]}>{time}</Text>
      {conditions}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  // Emoji carry their own colour, so this one is deliberately not themed.
  // Font scaling is off: at the largest accessibility sizes the glyph alone
  // would push the time out of the tile.
  emoji: { fontSize: 30, lineHeight: 36 },
  time: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: 0.5 },
  conditions: { fontSize: 12, fontWeight: '700', marginTop: -2 },
  compactRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  compactText: { flex: 1 },
  emojiCompact: { fontSize: 24, lineHeight: 29 },
  timeCompact: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.6 },
  conditionsCompact: { fontSize: 11.5, fontWeight: '700', marginTop: 1 },
});
