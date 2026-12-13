import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { radii, spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { withAlpha } from '../../store/useThemeStore';
import { useTimetableStore } from '../../store/useTimetableStore';
import { formatTimeLabel, formatWeekdayShort, isSameDate } from '../../lib/date';
import { ClassEntry } from '../../types';

const MINUTE = 60 * 1000;
/** How much of the wait the ring covers when nothing precedes the lesson. */
const DEFAULT_WINDOW = 60 * MINUTE;

function atTime(day: Date, hhmm: string): Date | null {
  const parts = (hhmm ?? '').split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const d = new Date(day);
  d.setHours(h, m, 0, 0);
  return d;
}

interface Slot {
  entry: ClassEntry;
  day: Date;
  start: number;
  end: number | null;
}

/** Every timetabled lesson from today onward, in order, for the next fortnight. */
function upcomingSlots(getClassesForDate: (d: Date) => ClassEntry[], now: number): Slot[] {
  const out: Slot[] = [];
  for (let offset = 0; offset < 14; offset += 1) {
    const day = new Date(now);
    day.setDate(day.getDate() + offset);
    const forDay = getClassesForDate(day)
      .map((entry) => {
        const start = atTime(day, entry.startTime);
        const end = atTime(day, entry.endTime);
        return start ? { entry, day, start: start.getTime(), end: end ? end.getTime() : null } : null;
      })
      .filter((x): x is Slot => x !== null)
      .sort((a, b) => a.start - b.start);
    out.push(...forDay);
    // Two days of lessons is already more than the card can need; stopping
    // early keeps a fortnight of empty cycle days from being walked every tick.
    if (out.length >= 2 && offset >= 1) break;
  }
  return out;
}

type State =
  | { kind: 'now'; slot: Slot; next: Slot | null; progress: number; minutesLeft: number }
  | { kind: 'next'; slot: Slot; progress: number; minutesUntil: number }
  | { kind: 'clear' };

function describe(slots: Slot[], now: number): State {
  const current = slots.find((s) => s.end !== null && s.start <= now && s.end > now);
  if (current && current.end !== null) {
    const span = Math.max(1, current.end - current.start);
    const left = current.end - now;
    return {
      kind: 'now',
      slot: current,
      next: slots.find((s) => s.start >= (current.end as number)) ?? null,
      // The ring drains as the lesson runs.
      progress: Math.max(0, Math.min(1, left / span)),
      minutesLeft: Math.max(0, Math.ceil(left / MINUTE)),
    };
  }

  const next = slots.find((s) => s.start > now);
  if (!next) return { kind: 'clear' };

  // Fill the ring across the gap since the last lesson ended, so it reads as
  // filling up to the next one rather than jumping about.
  const prev = [...slots].reverse().find((s) => s.end !== null && (s.end as number) <= now);
  const windowStart = prev?.end ?? next.start - DEFAULT_WINDOW;
  const span = Math.max(1, next.start - windowStart);
  const waited = Math.max(0, now - windowStart);
  return {
    kind: 'next',
    slot: next,
    progress: Math.max(0, Math.min(1, waited / span)),
    minutesUntil: Math.max(0, Math.ceil((next.start - now) / MINUTE)),
  };
}

function Ring({
  size,
  progress,
  color,
  track,
  children,
}: {
  size: number;
  progress: number;
  color: string;
  track: string;
  children: React.ReactNode;
}) {
  const stroke = Math.round(size * 0.075);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={circumference * (1 - clamped)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringInner}>{children}</View>
    </View>
  );
}

/**
 * The tablet home screen's anchor: what is happening right now, at a size the
 * iPad's width earns. Falls back through "up next" to a clear-day message, so
 * it is never an empty box.
 */
export function TabletNowCard({ onPress }: { onPress?: () => void }) {
  const t = useBaseTheme();
  const getClassesForDate = useTimetableStore((s) => s.getClassesForDate);
  const timetable = useTimetableStore((s) => s.timetable);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // Half a minute keeps the countdown honest without waking the UI constantly.
    const id = setInterval(() => setNow(Date.now()), 30 * 1000);
    return () => clearInterval(id);
  }, []);

  const state = useMemo(() => {
    if (!timetable) return { kind: 'clear' } as State;
    return describe(upcomingSlots(getClassesForDate, now), now);
  }, [timetable, getClassesForDate, now]);

  const ringColor = state.kind === 'now' ? state.slot.entry.color || t.accent : t.accent;

  function dayPrefix(day: Date): string {
    if (isSameDate(day, new Date(now))) return '';
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return isSameDate(day, tomorrow) ? 'Tomorrow · ' : `${formatWeekdayShort(day)} · `;
  }

  let kicker = 'NOTHING SCHEDULED';
  let title = 'No classes coming up';
  let meta = 'Add classes to your timetable to see them here.';
  let value = '—';
  let unit = '';
  let pill: string | null = null;

  if (state.kind === 'now') {
    const c = state.slot.entry;
    kicker = 'IN CLASS NOW';
    title = c.name || 'Untitled Class';
    meta = [
      `${formatTimeLabel(c.startTime)}${c.endTime ? ` – ${formatTimeLabel(c.endTime)}` : ''}`,
      [c.room, c.teacher].filter(Boolean).join(' · '),
    ]
      .filter(Boolean)
      .join('  ·  ');
    value = String(state.minutesLeft);
    unit = state.minutesLeft === 1 ? 'MIN LEFT' : 'MINS LEFT';
    if (state.next) {
      const n = state.next.entry;
      pill = `Up next · ${n.name || 'Untitled'}${n.room ? `, ${n.room}` : ''}`;
    }
  } else if (state.kind === 'next') {
    const c = state.slot.entry;
    kicker = 'UP NEXT';
    title = c.name || 'Untitled Class';
    meta = [
      `${dayPrefix(state.slot.day)}${formatTimeLabel(c.startTime)}${c.endTime ? ` – ${formatTimeLabel(c.endTime)}` : ''}`,
      [c.room, c.teacher].filter(Boolean).join(' · '),
    ]
      .filter(Boolean)
      .join('  ·  ');
    // Past an hour the minute count stops being useful; show the hours instead.
    if (state.minutesUntil >= 60) {
      const hrs = Math.round(state.minutesUntil / 60);
      value = String(hrs);
      unit = hrs === 1 ? 'HOUR AWAY' : 'HOURS AWAY';
    } else {
      value = String(state.minutesUntil);
      unit = state.minutesUntil === 1 ? 'MIN AWAY' : 'MINS AWAY';
    }
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: t.tileScrim, borderColor: withAlpha(t.onTile, 0.12) },
        pressed && onPress ? styles.pressed : null,
      ]}
    >
      <Ring
        size={148}
        progress={state.kind === 'clear' ? 0 : state.progress}
        color={ringColor}
        track={withAlpha(t.onTile, 0.16)}
      >
        <Text style={[styles.ringValue, { color: t.onTile }]} numberOfLines={1}>
          {value}
        </Text>
        {Boolean(unit) && <Text style={[styles.ringUnit, { color: t.onTileMuted }]}>{unit}</Text>}
      </Ring>

      <View style={styles.body}>
        <Text style={[styles.kicker, { color: t.accentLight }]}>{kicker}</Text>
        <Text style={[styles.title, { color: t.onTile }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.meta, { color: t.onTileMuted }]} numberOfLines={2}>
          {meta}
        </Text>
        {pill !== null && (
          <View style={[styles.pill, { backgroundColor: state.kind === 'now' && state.next ? state.next.entry.color || t.accent : t.accent }]}>
            <Text style={styles.pillText} numberOfLines={1}>
              {pill}
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxl,
    borderRadius: radii.xl,
    // The scrim is dark, and so is the bottom-right of the tile gradient, so a
    // hairline is what keeps the card readable as a card wherever it sits.
    borderWidth: 1,
    padding: spacing.xl,
    minHeight: 196,
  },
  pressed: { opacity: 0.85 },
  ringInner: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  ringValue: { fontSize: 40, fontWeight: '800', letterSpacing: -1 },
  ringUnit: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, marginTop: 1 },
  body: { flex: 1 },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 1.8 },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8, marginTop: 6 },
  meta: { fontSize: 15, fontWeight: '600', marginTop: 7 },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 7,
    marginTop: spacing.lg,
  },
  pillText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
