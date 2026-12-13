import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing } from '../theme/theme';
import { useBaseTheme } from '../theme/useBaseTheme';
import { withAlpha } from '../store/useThemeStore';
import { Lesson } from '../types';

/**
 * The lesson roadmap: each lesson is a tile, and an elbow track runs from one
 * to the next so the path reads as a route rather than a list. Tiles alternate
 * sides, which is what gives the whole thing its winding shape.
 *
 * Three states — done, next up, and locked-looking future lessons — so the one
 * thing to do right now is obvious at a glance.
 */

const TILE = 76;
const ROW_H = 150;
/** How far each tile sits from the centre line. */
const OFFSET = 0.26;

function LessonIcon({
  state,
  color,
  archived,
}: {
  state: 'done' | 'next' | 'later';
  color: string;
  archived?: boolean;
}) {
  if (state === 'done') return <Ionicons name="checkmark" size={30} color={color} />;
  if (state === 'next') return <Ionicons name="create-outline" size={28} color={color} />;
  // A padlock in a retired plan would promise it opens once the lesson before
  // it is done. Nothing in an archived plan unlocks, so it reads as simply
  // unfinished instead.
  if (archived) return <Ionicons name="ellipse-outline" size={22} color={color} />;
  return <Ionicons name="lock-closed" size={22} color={color} />;
}

export function LessonMap({
  lessons,
  completedIds,
  onPressLesson,
  onPressLocked,
  startSide = 'left',
  continues = false,
  archived = false,
}: {
  lessons: Lesson[];
  completedIds: string[];
  onPressLesson?: (lesson: Lesson) => void;
  /** A later lesson was tapped before the one before it was finished. */
  onPressLocked?: (lesson: Lesson) => void;
  /**
   * Which side the first tile sits on. Plans are drawn one after another, so
   * a plan that follows another has to pick up the alternation where the one
   * above it left off, or the track would double back on itself.
   */
  startSide?: 'left' | 'right';
  /** Draw a track below the last tile, into the plan that follows this one. */
  continues?: boolean;
  /**
   * A plan that has been retired. Nothing in it is "next" — the route it
   * described is over — and nothing is locked, because there is no longer an
   * order to keep to.
   */
  archived?: boolean;
}) {
  const t = useBaseTheme();
  const done = new Set(completedIds);

  // The first unfinished lesson is the one being pointed at. An archived plan
  // points at nothing: -1 never matches an index.
  const nextIndex = archived ? -1 : lessons.findIndex((l) => !done.has(l.id));

  const stateOf = (lesson: Lesson, i: number): 'done' | 'next' | 'later' =>
    done.has(lesson.id) ? 'done' : i === nextIndex ? 'next' : 'later';

  return (
    <View style={styles.wrap}>
      {lessons.map((lesson, i) => {
        const state = stateOf(lesson, i);
        // Alternate sides, continuing the swing of whatever came before.
        const flip = startSide === 'right' ? 1 : 0;
        const left = (i + flip) % 2 === 0;
        const nextLeft = (i + 1 + flip) % 2 === 0;
        const isLast = i === lessons.length - 1;

        const tint =
          state === 'done' ? colors.green : state === 'next' ? t.accent : withAlpha(t.text, 0.35);
        const fill =
          state === 'done'
            ? withAlpha(colors.green, 0.16)
            : state === 'next'
            ? withAlpha(t.accent, 0.2)
            : withAlpha(t.text, 0.05);

        return (
          <View key={lesson.id} style={styles.row}>
            {/* The track to the following lesson, drawn behind the tiles. */}
            {(!isLast || continues) && (
              <Connector
                fromLeft={left}
                toLeft={nextLeft}
                color={withAlpha(t.text, t.isLight ? 0.18 : 0.16)}
              />
            )}

            <View style={[styles.tileRow, left ? styles.alignLeft : styles.alignRight]}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                  state === 'later' && !archived
                    ? onPressLocked?.(lesson)
                    : onPressLesson?.(lesson)
                }
                style={styles.tileTap}
              >
                <View
                  style={[
                    styles.tile,
                    { backgroundColor: fill, borderColor: tint },
                    state === 'next' && { shadowColor: t.accent, ...styles.tileGlow },
                  ]}
                >
                  <LessonIcon state={state} color={tint} archived={archived} />
                </View>

                <Text
                  style={[styles.step, { color: state === 'later' ? t.muted : tint }]}
                  numberOfLines={1}
                >
                  {state === 'done'
                    ? 'Completed'
                    : archived
                    ? 'Not finished'
                    : `Lesson ${i + 1}`}
                </Text>
                <Text
                  style={[styles.title, { color: state === 'later' ? t.secondary : t.text }]}
                  numberOfLines={2}
                >
                  {lesson.title}
                </Text>
                <Text style={[styles.meta, { color: t.muted }]} numberOfLines={1}>
                  {lesson.durationMin} min · {lesson.unitTitle}
                </Text>
              </TouchableOpacity>
            </View>

          </View>
        );
      })}
    </View>
  );
}

/**
 * The elbow between two tiles. Drawn as a rounded S so the route reads as one
 * continuous path rather than a set of separate rules.
 */
function Connector({
  fromLeft,
  toLeft,
  color,
}: {
  fromLeft: boolean;
  toLeft: boolean;
  color: string;
}) {
  const x1 = fromLeft ? OFFSET * 100 : (1 - OFFSET) * 100;
  const x2 = toLeft ? OFFSET * 100 : (1 - OFFSET) * 100;
  // Control points held at the mid-height give the curve its even shoulders.
  const d = `M ${x1} 8 C ${x1} 55, ${x2} 45, ${x2} 96`;
  return (
    <View style={styles.connector} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Path
          d={d}
          stroke={color}
          strokeWidth={2.5}
          fill="none"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: spacing.md },
  row: { height: ROW_H, justifyContent: 'flex-start' },
  connector: {
    position: 'absolute',
    top: TILE / 2,
    left: 0,
    right: 0,
    height: ROW_H,
  },
  tileRow: { flexDirection: 'row' },
  alignLeft: { justifyContent: 'flex-start', paddingLeft: '4%' },
  alignRight: { justifyContent: 'flex-end', paddingRight: '4%' },
  tileTap: { width: '46%', alignItems: 'center' },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radii.lg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileGlow: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
    elevation: 8,
  },
  step: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: spacing.sm,
  },
  title: { fontSize: 13, fontWeight: '800', textAlign: 'center', marginTop: 2 },
  meta: { fontSize: 10, fontWeight: '600', marginTop: 2, textAlign: 'center' },
});
