import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { classColors, colors, radii, spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { useTimetableStore } from '../../store/useTimetableStore';
import { useSubjectDataStore } from '../../store/useSubjectDataStore';
import { formatStudyHM } from '../../lib/date';
import {
  bestStreak,
  heatmapColumns,
  longestSession,
  mondayOf,
  subjectTotals,
  topTopics,
  weekBars,
  weekOnWeek,
} from '../../lib/studyStats';
import { TabletWeekChart } from './TabletWeekChart';
import { TabletSubjectDonut } from './TabletSubjectDonut';
import { TabletStudyHeatmap, HeatmapScale } from './TabletStudyHeatmap';

/** Weeks of history in the calendar. Chosen to fill the iPad's width at a readable cell size. */
const HEATMAP_WEEKS = 22;

function fallbackColor(name: string): string {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  return classColors[h % classColors.length];
}

function Panel({
  title,
  right,
  children,
  style,
  onPress,
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  style?: object;
  onPress?: () => void;
}) {
  const t = useBaseTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.panel,
        { backgroundColor: t.card, borderColor: t.cardBorder },
        style,
        pressed && onPress ? styles.pressed : null,
      ]}
    >
      <View style={styles.panelHead}>
        <Text style={[styles.panelTitle, { color: t.muted }]}>{title}</Text>
        {right}
      </View>
      {children}
    </Pressable>
  );
}

/**
 * The tablet home screen's stats section: the week in detail, where the time
 * went, and months of history. Replaces the phone's stacked StudyTotalsCard +
 * WeeklyStudyCard, which on an iPad were two narrow charts in a very wide page.
 */
export function TabletStudyStats({
  onPressBreakdown,
  onPressCalendar,
}: {
  onPressBreakdown?: () => void;
  onPressCalendar?: () => void;
}) {
  const t = useBaseTheme();
  const bySubject = useSubjectDataStore((s) => s.bySubject);
  const getOverallStreak = useSubjectDataStore((s) => s.getOverallStreak);
  const getSubjects = useTimetableStore((s) => s.getSubjects);

  const stats = useMemo(() => {
    const palette = new Map(getSubjects().map((s) => [s.name, s.color]));
    const colorOf = (name: string) => palette.get(name) ?? fallbackColor(name);

    const now = new Date();
    const monday = mondayOf(now);
    const bars = weekBars(bySubject, colorOf, 0, now);
    const comparison = weekOnWeek(bySubject, now);
    const weekTotals = subjectTotals(bySubject, colorOf, monday.getTime());

    return {
      bars,
      comparison,
      weekTotals,
      allTimeTotals: subjectTotals(bySubject, colorOf),
      // Monday-first index for highlighting today on the x-axis.
      todayIndex: (now.getDay() + 6) % 7,
      longest: longestSession(bySubject),
      best: bestStreak(bySubject),
      topics: topTopics(bySubject, colorOf, 5),
      heat: heatmapColumns(bySubject, HEATMAP_WEEKS, now),
    };
  }, [bySubject, getSubjects]);

  const streak = getOverallStreak();
  const { thisWeek, delta, daysElapsed } = stats.comparison;
  const average = daysElapsed > 0 ? Math.round(thisWeek / daysElapsed) : 0;
  const hasData = thisWeek > 0 || stats.weekTotals.length > 0 || stats.longest !== null;

  const deltaColor = delta > 0 ? colors.green : delta < 0 ? colors.amber : t.onCardMuted;
  const deltaLabel =
    delta === 0 ? 'Same as last week' : `${delta > 0 ? '+' : '−'}${formatStudyHM(Math.abs(delta))}`;

  // A week that hasn't started yet would leave this panel an empty box beside
  // a full one — so with nothing logged this week it shows the all-time split
  // instead, and says so. Only a genuinely empty history falls through.
  const useWeek = stats.weekTotals.length > 0;
  const donutTotals = useWeek ? stats.weekTotals : stats.allTimeTotals;
  const donutTotal = donutTotals.reduce((sum, x) => sum + x.seconds, 0);

  const topicMax = stats.topics[0]?.seconds ?? 1;

  // Sessions logged without a topic are filed under "General", so without this
  // the panel can list "General" several times over. An untitled topic shows
  // its subject instead, and any name that still repeats is qualified by it.
  const topicNames = useMemo(() => {
    const base = stats.topics.map((x) => (x.topic === 'General' ? x.subject : x.topic));
    const seen = new Map<string, number>();
    base.forEach((n) => seen.set(n, (seen.get(n) ?? 0) + 1));
    return base.map((n, i) => ((seen.get(n) ?? 0) > 1 ? `${n} · ${stats.topics[i].subject}` : n));
  }, [stats.topics]);


  return (
    <View style={styles.root}>
      {/* ---- Row 1: the week, with the headline numbers beside it ---- */}
      <View style={styles.row}>
        <Panel title="STUDY TIME · THIS WEEK" style={styles.grow} onPress={onPressCalendar}>
          <View style={styles.headlineRow}>
            <View>
              <Text style={[styles.headline, { color: t.onCard }]}>{formatStudyHM(thisWeek)}</Text>
            </View>
            <View style={styles.headlineRight}>
              <Text style={[styles.panelTitle, { color: t.muted }]}>VS LAST WEEK</Text>
              <Text style={[styles.delta, { color: deltaColor }]}>{deltaLabel}</Text>
            </View>
          </View>
          <View style={styles.chartWrap}>
            <TabletWeekChart bars={stats.bars} todayIndex={stats.todayIndex} />
          </View>
          {stats.weekTotals.length > 0 && (
            <View style={styles.legend}>
              {stats.weekTotals.slice(0, 5).map((s) => (
                <View key={s.name} style={styles.legendItem}>
                  <View style={[styles.swatch, { backgroundColor: s.color }]} />
                  <Text style={[styles.legendText, { color: t.onCardSecondary }]} numberOfLines={1}>
                    {s.name}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </Panel>

        <View style={styles.rail}>
          <Panel title="DAILY AVERAGE" style={styles.grow}>
            <Text style={[styles.railValue, { color: t.onCard }]}>{formatStudyHM(average)}</Text>
            <Text style={[styles.railMeta, { color: t.onCardMuted }]} numberOfLines={1}>
              Across {daysElapsed} {daysElapsed === 1 ? 'day' : 'days'} this week
            </Text>
          </Panel>

          <Panel title="LONGEST SESSION" style={styles.grow}>
            <Text style={[styles.railValue, { color: t.onCard }]}>
              {stats.longest ? formatStudyHM(stats.longest.seconds) : '—'}
            </Text>
            <Text style={[styles.railMeta, { color: t.onCardMuted }]} numberOfLines={1}>
              {stats.longest ? stats.longest.subject : 'No sessions yet'}
            </Text>
          </Panel>

          <Panel
            title="CURRENT STREAK"
            style={[styles.grow, { backgroundColor: t.accentSoftBg, borderColor: t.accent }]}
          >
            <Text style={[styles.railValue, { color: t.onCard }]}>
              {streak} {streak === 1 ? 'day' : 'days'}
            </Text>
            <Text style={[styles.railMeta, { color: t.onCardMuted }]} numberOfLines={1}>
              Best ever · {stats.best} {stats.best === 1 ? 'day' : 'days'}
            </Text>
          </Panel>
        </View>
      </View>

      {/* ---- Row 2: the split, and what was actually worked on ---- */}
      <View style={styles.row}>
        <Panel
          title={`WHERE YOUR TIME GOES · ${useWeek ? 'THIS WEEK' : 'ALL TIME'}`}
          style={styles.grow}
          onPress={onPressBreakdown}
        >
          {donutTotal === 0 ? (
            <Text style={[styles.empty, { color: t.onCardMuted }]}>
              Finish a study session and your subject split will appear here.
            </Text>
          ) : (
            <View style={styles.donutRow}>
              <TabletSubjectDonut
                totals={donutTotals}
                caption={useWeek ? 'THIS WEEK' : 'ALL TIME'}
                centreLabel={formatStudyHM(donutTotal).replace(/ \d+m$/, '')}
              />
              <View style={styles.key}>
                {/* The "+N more" line below would otherwise push the names up
                    off the ring's midline. An empty line of the same height
                    above them puts the column back in balance. */}
                {donutTotals.length > 5 && <View style={styles.keyBalance} />}
                {donutTotals.slice(0, 5).map((s) => (
                  <View key={s.name} style={styles.keyRow}>
                    <View style={[styles.swatch, { backgroundColor: s.color }]} />
                    <Text style={[styles.keyName, { color: t.onCard }]} numberOfLines={1}>
                      {s.name}
                    </Text>
                    <Text style={[styles.keyValue, { color: t.onCardSecondary }]}>
                      {formatStudyHM(s.seconds)}
                    </Text>
                  </View>
                ))}
                {/* The ring draws every subject, so a truncated key would leave
                    arcs on it that nothing accounts for. */}
                {donutTotals.length > 5 && (
                  <Text style={[styles.keyMore, { color: t.onCardMuted }]}>
                    +{donutTotals.length - 5} more
                  </Text>
                )}
              </View>
            </View>
          )}
        </Panel>

        <Panel title="TOP TOPICS · ALL TIME" style={styles.grow} onPress={onPressBreakdown}>
          {stats.topics.length === 0 ? (
            <Text style={[styles.empty, { color: t.onCardMuted }]}>
              Topics you study will be ranked here.
            </Text>
          ) : (
            stats.topics.map((x, i) => (
              <View key={`${x.subject}-${x.topic}`} style={styles.topicRow}>
                <View style={styles.topicLabels}>
                  <Text style={[styles.topicName, { color: t.onCard }]} numberOfLines={1}>
                    {topicNames[i]}
                  </Text>
                  <Text style={[styles.topicTime, { color: t.onCardMuted }]}>
                    {formatStudyHM(x.seconds)}
                  </Text>
                </View>
                <View style={[styles.topicTrack, { backgroundColor: t.cardBorder }]}>
                  <View
                    style={[
                      styles.topicFill,
                      { width: `${Math.max(4, (x.seconds / topicMax) * 100)}%`, backgroundColor: x.color },
                    ]}
                  />
                </View>
              </View>
            ))
          )}
        </Panel>
      </View>

      {/* ---- Row 3: months of history, which only a wide screen can show ---- */}
      <Panel
        title={`STUDY CALENDAR · LAST ${HEATMAP_WEEKS} WEEKS`}
        right={<HeatmapScale />}
        onPress={onPressCalendar}
      >
        <View style={styles.heatWrap}>
          <TabletStudyHeatmap columns={stats.heat} />
        </View>
        {!hasData && (
          <Text style={[styles.empty, { color: t.onCardMuted }]}>
            Finish a study session and it will appear here.
          </Text>
        )}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.lg },
  grow: { flex: 1 },
  rail: { width: 232, gap: spacing.lg },
  panel: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.xl,
  },
  pressed: { opacity: 0.85 },
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  panelTitle: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.6 },
  headlineRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headlineRight: { alignItems: 'flex-end' },
  headline: { fontSize: 33, fontWeight: '800', letterSpacing: -1 },
  delta: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  chartWrap: { marginTop: spacing.lg },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.lg },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendText: { fontSize: 12.5, fontWeight: '700' },
  swatch: { width: 11, height: 11, borderRadius: 3 },
  railValue: { fontSize: 29, fontWeight: '800', letterSpacing: -0.8, marginTop: 2 },
  railMeta: { fontSize: 12.5, fontWeight: '700', marginTop: 5 },
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, marginTop: spacing.md },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 7 },
  keyName: { flex: 1, fontSize: 14.5, fontWeight: '700' },
  keyValue: { fontSize: 13.5, fontWeight: '800' },
  key: { flex: 1, justifyContent: 'center' },
  /** Matches keyMore's line box plus its margin. */
  keyBalance: { height: 15 + 7 },
  keyMore: { fontSize: 12.5, fontWeight: '700', marginTop: 7, marginLeft: 11 + 12 },
  topicRow: { marginTop: spacing.md },
  topicLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  topicName: { flex: 1, fontSize: 14, fontWeight: '700', marginRight: spacing.md },
  topicTime: { fontSize: 12.5, fontWeight: '800' },
  topicTrack: { height: 9, borderRadius: 99, overflow: 'hidden' },
  topicFill: { height: '100%', borderRadius: 99 },
  heatWrap: { marginTop: spacing.md },
  empty: { fontSize: 14, marginTop: spacing.md, lineHeight: 20 },
});
