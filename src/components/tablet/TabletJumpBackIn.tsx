import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { classColors, radii, spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { useSubjectProfileStore } from '../../store/useSubjectProfileStore';
import { useTimetableStore } from '../../store/useTimetableStore';

function fallbackColor(name: string): string {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return classColors[h % classColors.length];
}

export interface JumpTarget {
  subjectName: string;
  lessonId: string;
  lessonTitle: string;
  /** 1-based position in the plan, for "Lesson 6 of 9". */
  position: number;
  totalLessons: number;
  doneCount: number;
  color: string;
}

/**
 * The lesson each subject is up to. Subjects whose plan is finished drop out —
 * this is a way back into work in progress, not a list of everything.
 */
function useJumpTargets(limit: number): JumpTarget[] {
  const bySubject = useSubjectProfileStore((s) => s.bySubject);
  const getSubjects = useTimetableStore((s) => s.getSubjects);

  return useMemo(() => {
    const palette = new Map(getSubjects().map((s) => [s.name, s.color]));
    const out: JumpTarget[] = [];

    Object.values(bySubject).forEach((profile) => {
      const lessons = profile.lessonMap?.lessons ?? [];
      if (lessons.length === 0) return;
      const done = new Set(profile.completedLessonIds);
      const index = lessons.findIndex((l) => !done.has(l.id));
      if (index === -1) return; // Whole plan finished.
      const lesson = lessons[index];
      out.push({
        subjectName: profile.subjectName,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        position: index + 1,
        totalLessons: lessons.length,
        doneCount: done.size,
        color: palette.get(profile.subjectName) ?? fallbackColor(profile.subjectName),
      });
    });

    // Furthest along first: the subject you're most invested in leads.
    return out
      .sort((a, b) => b.doneCount / b.totalLessons - a.doneCount / a.totalLessons)
      .slice(0, limit);
  }, [bySubject, getSubjects]);
}

export function TabletJumpBackIn({
  onOpen,
  label,
  limit = 3,
}: {
  onOpen: (target: JumpTarget) => void;
  /** Section heading. Rendered here so it disappears with an empty section. */
  label?: string;
  limit?: number;
}) {
  const t = useBaseTheme();
  const targets = useJumpTargets(limit);
  if (targets.length === 0) return null;

  return (
    <View>
      {Boolean(label) && (
        <Text style={[styles.sectionLabel, { color: t.muted }]}>{label}</Text>
      )}
      <View style={styles.row}>
      {targets.map((x) => {
        const pct = Math.round((x.doneCount / x.totalLessons) * 100);
        return (
          <Pressable
            key={x.subjectName}
            onPress={() => onOpen(x)}
            style={({ pressed }) => [
              styles.card,
              { backgroundColor: t.card, borderColor: t.cardBorder, borderLeftColor: x.color },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.title, { color: t.onCard }]} numberOfLines={1}>
              {x.lessonTitle}
            </Text>
            <Text style={[styles.meta, { color: t.onCardMuted }]} numberOfLines={1}>
              {x.subjectName} · Lesson {x.position} of {x.totalLessons}
            </Text>
            <View style={[styles.track, { backgroundColor: t.cardBorder }]}>
              <View style={[styles.fill, { width: `${Math.max(3, pct)}%`, backgroundColor: x.color }]} />
            </View>
          </Pressable>
        );
      })}
      {/* Keeps three cards on the same grid when fewer subjects have plans. */}
        {Array.from({ length: Math.max(0, limit - targets.length) }).map((_, i) => (
          <View key={`gap-${i}`} style={styles.spacer} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The same gap every other row of tablet panels uses.
  row: { flexDirection: 'row', gap: spacing.md },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: spacing.xxl,
    marginBottom: spacing.md,
  },
  card: {
    flex: 1,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: spacing.lg,
  },
  spacer: { flex: 1 },
  pressed: { opacity: 0.85 },
  title: { fontSize: 16.5, fontWeight: '800' },
  meta: { fontSize: 12.5, fontWeight: '700', marginTop: 5 },
  track: { height: 7, borderRadius: 99, marginTop: spacing.md, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99 },
});
