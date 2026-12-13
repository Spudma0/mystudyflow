import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect, CompositeNavigationProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors, radii, spacing } from '../../theme/theme';
import { useBaseTheme } from '../../theme/useBaseTheme';
import { withAlpha } from '../../store/useThemeStore';
import { LineGridBackground } from '../../components/LineGridBackground';
import { Avatar } from '../../components/Avatar';
import { StreakFlame } from '../../components/StreakFlame';
import { StudyTotalsCard } from '../../components/StudyTotalsCard';
import { WeeklyStudyCard } from '../../components/WeeklyStudyCard';
import { useTimetableStore } from '../../store/useTimetableStore';
import { useRemindersStore } from '../../store/useRemindersStore';
import { isReminderDone } from '../../lib/reminders';
import { useSubjectDataStore } from '../../store/useSubjectDataStore';
import { useAppOpenStore } from '../../store/useAppOpenStore';
import {
  useWidgetsStore,
  WIDGET_META,
  WidgetId,
  SPAN_CAPACITY,
  spanFor,
} from '../../store/useWidgetsStore';
import { useIsTablet } from '../../lib/useIsTablet';
import { NextLessonWidget } from '../../components/NextLessonWidget';
import { ClockWidget } from '../../components/ClockWidget';
import { AnalogClockWidget } from '../../components/AnalogClockWidget';
import { DateWidget } from '../../components/DateWidget';
import { ChecklistWidget } from '../../components/ChecklistWidget';
import { ExamFocusWidget } from '../../components/ExamFocusWidget';
import { WidgetSettingsSheet } from '../../components/WidgetSettingsSheet';
import {
  formatHeaderDate,
  todayWeekdayName,
  formatTimeLabel,
  daysUntil,
  formatTimeOfDay,
  formatDayLeftLabel,
  formatShortDate,
  timeGreeting,
} from '../../lib/date';
import { useAuthStore } from '../../store/useAuthStore';
import { RootTabParamList, HomeStackParamList } from '../../navigation/types';
import { ClassEntry } from '../../types';
import { TabletNowCard } from '../../components/tablet/TabletNowCard';
import { TabletStudyStats } from '../../components/tablet/TabletStudyStats';
import { TabletJumpBackIn } from '../../components/tablet/TabletJumpBackIn';
import { TabletChecklist } from '../../components/tablet/TabletChecklist';
import { TabletWeekBars } from '../../components/tablet/TabletWeekBars';

/**
 * Widgets small enough to be re-cut as short wide tiles in the tablet hero's
 * rail. The plain numbers, plus the clock and the date, which both have a
 * compact form of their own. Everything else paints its own card and keeps its
 * normal place in the strip below.
 */
const RAIL_WIDGETS: WidgetId[] = [
  'streak',
  'exam',
  'classesLeft',
  'studyToday',
  'clock',
  'date',
];
/** Rail widgets that bring their own layout rather than a number and a label. */
const SELF_DRAWN_RAIL: WidgetId[] = ['clock', 'date'];
/** How many fit beside the hero card without squashing it. */
const RAIL_CAPACITY = 3;
/**
 * Where the tile gradient's three colours land.
 *
 * The phone's tile is nearly square, so reaching the dark base at 70% of the
 * diagonal reads as depth. A tablet's tile is more than twice as wide as it is
 * tall, which drags that same stop to roughly the middle of the row and leaves
 * the right-hand third flat black. Stretching the stops over the full diagonal
 * keeps the accent across the width, as the design intends.
 */
const TILE_GRADIENT_STOPS = (tablet: boolean): [number, number, number] =>
  tablet ? [0, 0.68, 1] : [0.3, 0.5, 0.7];

/** Minutes past midnight where the tablet schedule splits into two columns. */
const MIDDAY_MINUTES = 12 * 60;

type HomeNav = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList>,
  BottomTabNavigationProp<RootTabParamList>
>;

/** First name for the greeting; falls back to something friendly if it's blank. */
function firstNameOf(fullName?: string): string {
  const first = (fullName ?? '').trim().split(/\s+/)[0];
  return first || 'there';
}

function initialsOf(fullName?: string, email?: string): string {
  const source = (fullName ?? '').trim() || (email ?? '');
  const parts = source.split(/[\s@.]+/).filter(Boolean).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || '?';
}

// Side-bar accent colour per reminder category: exam=pink, assignment=orange, personal=green.
function reminderAccentColor(category: string): string {
  if (category === 'Exam') return colors.rose;
  if (category === 'Personal') return colors.green;
  return colors.amber;
}

// Urgency pill colour by days until due: ≤2d red, 3–5d amber, 6d+ green.
function urgencyStyle(dueDate: string): { color: string; bg: string } {
  const d = daysUntil(dueDate);
  if (d <= 2) return { color: colors.danger, bg: colors.dangerBg };
  if (d <= 5) return { color: colors.amber, bg: colors.amberBg };
  return { color: colors.green, bg: 'rgba(34, 197, 94, 0.14)' };
}

function timeToMinutes(time24: string): number | null {
  if (!time24) return null;
  const [h, m] = time24.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Slides + fades its child in from the side as it crosses the top of the
 * viewport — so scrolling back up to the schedule reveals each slot smoothly.
 * Position is derived from the live scroll offset, so it re-plays each time the
 * row re-enters view.
 */
function RevealRow({
  scrollY,
  baseY,
  children,
}: {
  scrollY: Animated.Value;
  baseY: number;
  children: React.ReactNode;
}) {
  const [rowY, setRowY] = useState(0);
  const ready = rowY > 0;
  const abs = baseY + rowY;
  // A long, eased run-out: the row barely stirs for the first half of the travel
  // and only lets go close to the top, so it dissolves rather than blinking out.
  const range = [abs - 190, abs - 142, abs - 98, abs - 56, abs - 14];
  const track = (output: number[]) =>
    ready
      ? scrollY.interpolate({ inputRange: range, outputRange: output, extrapolate: 'clamp' })
      : output[0];
  const translateX = track([0, 2, 9, 24, 44]);
  const opacity = track([1, 0.98, 0.84, 0.42, 0]);
  const scale = track([1, 1, 0.995, 0.975, 0.95]);
  return (
    <Animated.View
      onLayout={(e) => setRowY(e.nativeEvent.layout.y)}
      style={{ opacity, transform: [{ translateX }, { scale }] }}
    >
      {children}
    </Animated.View>
  );
}

export function HomeScreen() {
  const navigation = useNavigation<HomeNav>();
  const insets = useSafeAreaInsets();

  const profile = useAuthStore((s) => s.profile);
  const email = useAuthStore((s) => s.session?.user.email);

  const timetable = useTimetableStore((s) => s.timetable);
  const getClassesForDate = useTimetableStore((s) => s.getClassesForDate);
  const getSubjects = useTimetableStore((s) => s.getSubjects);

  const reminders = useRemindersStore((s) => s.reminders);
  const getUpcoming = useRemindersStore((s) => s.getUpcoming);

  const bySubject = useSubjectDataStore((s) => s.bySubject); // subscribed so streak/dots refresh when sessions log
  const getOverallStreak = useSubjectDataStore((s) => s.getOverallStreak);
  const consumeStreakIgnite = useAppOpenStore((s) => s.consumeStreakIgnite);
  // Bumped to replay the dormant→flame ignition burst when a new streak begins.
  const [igniteNonce, setIgniteNonce] = useState(0);
  const getStudiedSubjectsOn = useSubjectDataStore((s) => s.getStudiedSubjectsOn);

  const t = useBaseTheme();

  // --- Stat button data ---
  const streak = getOverallStreak();

  // Play the ignition burst once per new streak: identify the streak by the day
  // it began (today − (streak−1) days). When the user re-lights the flame after a
  // gap, that start-day is new, so returning to Home plays the burst.
  useFocusEffect(
    useCallback(() => {
      if (streak <= 0) return;
      const start = new Date();
      start.setDate(start.getDate() - (streak - 1));
      const key = `${start.getFullYear()}-${start.getMonth()}-${start.getDate()}`;
      if (consumeStreakIgnite(key)) setIgniteNonce((n) => n + 1);
    }, [streak, consumeStreakIgnite])
  );

  const todaysClasses = timetable ? getClassesForDate(new Date()) : [];
  const upcomingReminders = getUpcoming();

  const sortedClasses = [...todaysClasses].sort(
    (a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0)
  );
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const classesLeft = todaysClasses.filter((c) => {
    const end = timeToMinutes(c.endTime);
    return end === null || end > nowMin;
  }).length;

  // --- Calendar strip: 7 days centered on today ---
  const subjectColorByName = new Map(getSubjects().map((s) => [s.name, s.color]));
  const calendarDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + (i - 3));
    return d;
  });
  const todayDate = now.getDate();

  // The dot row only earns its height when one of the seven days on screen
  // actually has study to show — otherwise the pill hugs the date numbers.
  const showDots = calendarDays.some((d) => getStudiedSubjectsOn(d).length > 0);

  // Next exam (soonest upcoming) + whole days until it, for the home stat button.
  const nextExam =
    [...reminders]
      .filter(
        (r) =>
          r.category === 'Exam' &&
          !isReminderDone(r) &&
          new Date(r.dueDate).getTime() > Date.now()
      )
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())[0] ?? null;
  const examDays = nextExam ? Math.max(0, daysUntil(nextExam.dueDate)) : null;

  // Minutes studied since midnight, for the "studied today" widget.
  const minutesToday = useMemo(() => {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const from = midnight.getTime();
    let seconds = 0;
    Object.values(bySubject).forEach((data) =>
      data.studySessions.forEach((s) => {
        if (s.startedAt >= from) seconds += s.durationSec;
      })
    );
    return Math.round(seconds / 60);
  }, [bySubject]);

  const scrollY = useRef(new Animated.Value(0)).current;
  const [scheduleTop, setScheduleTop] = useState(0);

  // --- Customisable widget strip ---
  const isTablet = useIsTablet();
  const widgetIds = useWidgetsStore((s) => s.widgets);
  const [widgetSheetOpen, setWidgetSheetOpen] = useState(false);
  const [strip, setStrip] = useState({ y: 0, height: 0 });

  // The hero rail takes the user's number widgets, in the order they chose
  // them. It is capped so the "now" card keeps the width it needs, and anything
  // left over simply stays in the strip — so every widget combination still
  // has somewhere to go.
  const railIds = useMemo(
    () =>
      isTablet ? widgetIds.filter((id) => RAIL_WIDGETS.includes(id)).slice(0, RAIL_CAPACITY) : [],
    [widgetIds, isTablet]
  );
  const stripIds = useMemo(
    () => widgetIds.filter((id) => !railIds.includes(id)),
    [widgetIds, railIds]
  );

  // Widgets share a row with others of the same width, up to that width's
  // capacity — three small, two medium, one full. A widget may ask for a
  // different width on a tablet, where a single cell is already phone-sized.
  const widgetRows = useMemo(() => {
    const rows: WidgetId[][] = [];
    stripIds.forEach((id) => {
      const meta = WIDGET_META[id];
      if (!meta) return;
      const span = spanFor(meta, isTablet);
      const last = rows[rows.length - 1];
      const canJoin =
        last && spanFor(WIDGET_META[last[0]], isTablet) === span && last.length < SPAN_CAPACITY[span];
      if (canJoin) last.push(id);
      else rows.push([id]);
    });
    return rows;
  }, [stripIds, isTablet]);

  // The strip dissolves as it slides under the top of the screen, on the same
  // easing as the schedule rows below it. The runway is scaled to the strip's
  // own height, so adding a tall widget doesn't make the fade feel rushed.
  const stripRange = [
    strip.y - 40,
    strip.y + strip.height * 0.2,
    strip.y + strip.height * 0.55,
    strip.y + strip.height * 0.95,
  ];
  const stripTrack = (output: number[]) =>
    strip.height > 0
      ? scrollY.interpolate({ inputRange: stripRange, outputRange: output, extrapolate: 'clamp' })
      : output[0];
  const stripOpacity = stripTrack([1, 0.96, 0.5, 0]);
  const stripShift = stripTrack([0, -4, -14, -28]);

  const widgetAction: Partial<Record<WidgetId, () => void>> = {
    exam: () => navigation.navigate('RemindersTab'),
    classesLeft: () => navigation.navigate('TimetableTab'),
    nextLesson: () => navigation.navigate('TimetableTab'),
    studyToday: () => navigation.navigate('StudyBreakdown'),
    checklist: () => navigation.navigate('RemindersTab'),
    date: () => navigation.navigate('StudyCalendar'),
  };

  // --- Sticky header: the hero folds into a bar once it scrolls away ---
  const [tileHeight, setTileHeight] = useState(0);
  const [stickyOn, setStickyOn] = useState(false);
  const stickyStart = tileHeight - 200;
  const stickyEnd = tileHeight - 110;
  const stickyTrack = (output: number[]) =>
    isTablet && tileHeight > 0
      ? scrollY.interpolate({ inputRange: [stickyStart, stickyEnd], outputRange: output, extrapolate: 'clamp' })
      : output[0];
  const stickyOpacity = stickyTrack([0, 1]);
  const stickySlide = stickyTrack([-18, 0]);

  // The bar must not swallow taps while it is still invisible, so its
  // interactivity is flipped from the same scroll position that reveals it.
  useEffect(() => {
    if (!isTablet || tileHeight <= 0) {
      setStickyOn(false);
      return;
    }
    const id = scrollY.addListener(({ value }) => setStickyOn(value > stickyEnd));
    return () => scrollY.removeListener(id);
  }, [isTablet, tileHeight, stickyEnd, scrollY]);

  // One tile alone would be stretched the whole height of the hero card — the
  // very thing the tablet layout exists to avoid. On its own it goes back to
  // the centred square the phone uses; two or three sit sideways.
  const railTall = railIds.length === 1;
  // The rail sits over the dark corner of the tile gradient, where a dark scrim
  // alone leaves the tiles invisible — the hairline is what makes them read.
  const railBorder = withAlpha(t.onTile, 0.12);

  /** A rail tile: the same figure as the strip widget, re-laid out sideways. */
  function renderRailWidget(id: WidgetId) {
    // These two draw their own compact layout, so the number-and-label shell
    // below would only get in their way.
    if (id === 'clock') return <ClockWidget compact />;
    if (id === 'date') return <DateWidget compact />;

    let leading: React.ReactNode = null;
    let value = '—';
    let label = '';
    if (id === 'streak') {
      leading = <StreakFlame lit={streak > 0} igniteNonce={igniteNonce} size={30} />;
      value = String(streak);
      label = streak === 1 ? 'day streak' : 'day streak';
    } else if (id === 'exam') {
      value = examDays !== null ? String(examDays) : '—';
      label = examDays !== null ? 'days to next exam' : 'no exams';
    } else if (id === 'classesLeft') {
      value = String(classesLeft);
      label = 'classes left today';
    } else if (id === 'studyToday') {
      value = String(minutesToday);
      label = 'minutes studied today';
    }
    return (
      <>
        {leading !== null && <View style={styles.railLeading}>{leading}</View>}
        <View style={railTall ? styles.railTextTall : styles.railText}>
          <Text
            style={[styles.railValue, railTall && styles.railValueTall, { color: t.onTile }]}
            numberOfLines={1}
          >
            {value}
          </Text>
          <Text
            style={[styles.railLabel, railTall && styles.railLabelTall, { color: t.onTileMuted }]}
            numberOfLines={2}
          >
            {label}
          </Text>
        </View>
      </>
    );
  }

  /** One lesson in the schedule. Shared by the phone list and the tablet columns. */
  function renderClassRow(c: ClassEntry) {
    return (
      <View key={c.id} style={styles.timelineRow}>
        <Text style={[styles.timelineTime, { color: t.text }]}>
          {c.startTime ? formatTimeLabel(c.startTime).replace(/ [AP]M/, '') : '--'}
        </Text>
        <View style={[styles.timelineCard, { backgroundColor: c.color }]}>
          <Text style={styles.timelineName}>{c.name || 'Untitled Class'}</Text>
          {isTablet ? (
            // One line of detail rather than three: at two columns the card is
            // wide enough that a rule and two icon rows are just padding, and
            // the schedule reads faster as a list of names.
            <Text style={styles.timelineMetaLine} numberOfLines={1}>
              {[
                c.startTime ? `${c.startTime}${c.endTime ? ` – ${c.endTime}` : ''}` : '',
                c.room,
                c.teacher,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : (
            <>
              <View style={styles.timelineDivider} />
              <View style={styles.timelineMetaRow}>
                <Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.85)" />
                <Text style={styles.timelineMeta}>
                  {c.startTime}{c.endTime ? ` – ${c.endTime}` : ''}
                </Text>
              </View>
              {Boolean(c.room || c.teacher) && (
                <View style={styles.timelineMetaRow}>
                  <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.timelineMeta}>
                    {[c.room, c.teacher].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              )}
            </>
          )}
        </View>
      </View>
    );
  }

  // The end of the last class of the day, for the line that closes the
  // afternoon column. Falls back to its start time for a class with no end.
  const lastOfDay = sortedClasses[sortedClasses.length - 1];
  const lastClassEnd = lastOfDay
    ? formatTimeLabel(lastOfDay.endTime || lastOfDay.startTime)
    : '';

  const morningClasses = sortedClasses.filter(
    (c) => (timeToMinutes(c.startTime) ?? 0) < MIDDAY_MINUTES
  );
  const afternoonClasses = sortedClasses.filter(
    (c) => (timeToMinutes(c.startTime) ?? 0) >= MIDDAY_MINUTES
  );

  function renderWidgetBody(id: WidgetId) {
    switch (id) {
      case 'streak':
        return (
          <>
            <View style={styles.flameWrap}>
              <StreakFlame lit={streak > 0} igniteNonce={igniteNonce} size={44} />
            </View>
            <Text style={[styles.statNumber, styles.statNumberBig, { color: t.onTile }]}>{streak}</Text>
            <Text style={[styles.statLabel, { color: t.onTileMuted }]}>day streak</Text>
          </>
        );
      case 'exam':
        return (
          <>
            <Text style={[styles.statNumber, styles.statNumberBig, { color: t.onTile }]}>
              {examDays !== null ? examDays : '—'}
            </Text>
            <Text style={[styles.statLabel, { color: t.onTileMuted }]}>
              {examDays !== null ? `days to${'\n'}next exam` : 'no exams'}
            </Text>
          </>
        );
      case 'classesLeft':
        return (
          <>
            <Text style={[styles.statNumber, styles.statNumberBig, { color: t.onTile }]}>{classesLeft}</Text>
            <Text style={[styles.statLabel, { color: t.onTileMuted }]}>classes left{'\n'}today</Text>
          </>
        );
      case 'studyToday':
        return (
          <>
            <Text style={[styles.statNumber, styles.statNumberBig, { color: t.onTile }]}>{minutesToday}</Text>
            <Text style={[styles.statLabel, { color: t.onTileMuted }]}>minutes{'\n'}studied today</Text>
          </>
        );
      case 'nextLesson':
        return <NextLessonWidget />;
      case 'clock':
        return <ClockWidget />;
      case 'analogClock':
        return <AnalogClockWidget />;
      case 'date':
        return <DateWidget />;
      case 'checklist':
        return <ChecklistWidget />;
      case 'examFocus':
        return <ExamFocusWidget />;
      default:
        return null;
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: t.base }]}>
      <LineGridBackground />
      <Animated.ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        {/* Overscroll patch: pulling down past the top would otherwise expose the
            page background as a thin bar above the tile. This pulls the tile's own
            colour up behind the bounce so nothing of the background shows. */}
        <View
          pointerEvents="none"
          style={[styles.overscrollPatch, { backgroundColor: t.tileGradient[0] }]}
        />

        {/* ---- Elevated gradient tile (accent → base) ---- */}
        <LinearGradient
          colors={t.tileGradient}
          locations={TILE_GRADIENT_STOPS(isTablet)}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          onLayout={(e) => setTileHeight(e.nativeEvent.layout.height)}
          style={[styles.tile, { paddingTop: insets.top + spacing.xl }]}
        >
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.greeting, { color: t.onTile }]}>
                {timeGreeting()}, {firstNameOf(profile?.full_name)}
              </Text>
              <Text style={[styles.dateLabel, { color: t.onTileMuted }]}>{formatHeaderDate()}</Text>
            </View>
            <Pressable
              onPress={() => navigation.navigate('ProfileTab')}
              hitSlop={8}
              style={({ pressed }) => pressed && styles.slotPressed}
            >
              <Avatar initials={initialsOf(profile?.full_name, email)} />
            </Pressable>
          </View>

          {/* ---- Tablet hero: what's happening now, with number tiles beside it ---- */}
          {isTablet && (
            <View style={styles.heroRow}>
              <TabletNowCard onPress={() => navigation.navigate('TimetableTab')} />
              {railIds.length > 0 && (
                <View style={styles.heroRail}>
                  {railIds.map((id) => (
                    <Pressable
                      key={id}
                      onPress={widgetAction[id]}
                      onLongPress={() => setWidgetSheetOpen(true)}
                      delayLongPress={350}
                      style={({ pressed }) => [
                        styles.railTile,
                        railTall && styles.railTileTall,
                        { backgroundColor: t.tileScrim, borderColor: railBorder },
                        pressed && styles.slotPressed,
                      ]}
                    >
                      {renderRailWidget(id)}
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* ---- Widget strip — long-press any widget to rearrange it ---- */}
          <Animated.View
            onLayout={(e) =>
              setStrip({ y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })
            }
            style={[styles.widgetStrip, { opacity: stripOpacity, transform: [{ translateY: stripShift }] }]}
          >
            {widgetRows.map((row, i) => (
              <View key={i} style={styles.statRow}>
                {row.map((id) => {
                  const bare = WIDGET_META[id].bare;
                  return (
                    <Pressable
                      key={id}
                      onPress={widgetAction[id]}
                      onLongPress={() => setWidgetSheetOpen(true)}
                      delayLongPress={350}
                      style={({ pressed }) => [
                        bare ? styles.bareSlot : [styles.statCard, { backgroundColor: t.cardScrim }],
                        pressed && styles.slotPressed,
                      ]}
                    >
                      {renderWidgetBody(id)}
                    </Pressable>
                  );
                })}
                {/* A row is only as full as the widgets in it, and every slot
                    flexes — so on a tablet two "third" widgets would stretch to
                    half the row each. Empty slots hold the grid open so a small
                    widget stays small. The phone is left alone: there a lone
                    widget filling the row is the whole point. */}
                {isTablet &&
                  Array.from({
                    length: SPAN_CAPACITY[spanFor(WIDGET_META[row[0]], true)] - row.length,
                  }).map((_, j) => <View key={`slot-${j}`} style={styles.emptySlot} />)}
              </View>
            ))}
          </Animated.View>

          {/* ---- Calendar strip (fixed styling — never themed) ---- */}
          <View style={styles.calendarPill}>
            {calendarDays.map((d) => {
              const isToday = d.getDate() === todayDate && d.getMonth() === now.getMonth();
              const isPast = d < now && !isToday;
              const studied = getStudiedSubjectsOn(d);
              const dotColors = studied.slice(0, 3).map((name) => subjectColorByName.get(name) ?? t.accent);
              return (
                <View key={d.toISOString()} style={styles.calendarDay}>
                  <View style={[styles.calendarDateWrap, isToday && styles.calendarToday]}>
                    <Text
                      style={[
                        styles.calendarDate,
                        isPast && styles.calendarDatePast,
                        isToday && styles.calendarDateToday,
                      ]}
                    >
                      {d.getDate()}
                    </Text>
                  </View>
                  {showDots && (
                    <View style={styles.dotRow}>
                      {dotColors.map((c, i) => (
                        <View key={i} style={[styles.dot, { backgroundColor: c }]} />
                      ))}
                      {studied.length > 3 && (
                        <View style={styles.dotPlusWrap}>
                          <Text style={styles.dotPlus}>+</Text>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </LinearGradient>

        {/* ---- Base layer content ---- */}
        <View style={styles.baseContent} onLayout={(e) => setScheduleTop(e.nativeEvent.layout.y)}>
          <Text style={[styles.sectionLabel, { color: t.muted }]}>TODAY'S SCHEDULE</Text>
          {sortedClasses.length === 0 ? (
            <Text style={[styles.emptyText, { color: t.muted }]}>No classes today</Text>
          ) : isTablet ? (
            // Two columns rather than one very wide one. The reveal-on-scroll
            // stagger is dropped here: side by side it reads as flicker, and on
            // an iPad the whole day is on screen without scrolling anyway.
            <View style={styles.scheduleColumns}>
              <View style={styles.scheduleColumn}>
                <Text style={[styles.columnLabel, { color: t.muted }]}>MORNING</Text>
                {morningClasses.length === 0 ? (
                  <Text style={[styles.emptyText, { color: t.muted }]}>Nothing before midday</Text>
                ) : (
                  morningClasses.map(renderClassRow)
                )}
              </View>
              <View style={styles.scheduleColumn}>
                <Text style={[styles.columnLabel, { color: t.muted }]}>AFTERNOON</Text>
                {afternoonClasses.length === 0 ? (
                  <Text style={[styles.emptyText, { color: t.muted }]}>Nothing after midday</Text>
                ) : (
                  <>
                    {afternoonClasses.map(renderClassRow)}
                    {/* Says where the day ends. Without it the column just
                        stops, which reads the same whether the timetable is
                        over or whether it simply has nothing more to show. */}
                    <View style={styles.timelineRow}>
                      <Text style={styles.timelineTime} />
                      <View style={[styles.dayEnd, { borderColor: t.cardBorder }]}>
                        <Text style={[styles.dayEndText, { color: t.muted }]}>
                          Nothing after {lastClassEnd}
                        </Text>
                      </View>
                    </View>
                  </>
                )}
              </View>
            </View>
          ) : (
            sortedClasses.map((c) => (
              <RevealRow key={c.id} scrollY={scrollY} baseY={scheduleTop}>
                {renderClassRow(c)}
              </RevealRow>
            ))
          )}

          {/* The check list and the week's shape, side by side. These replaced
              the Upcoming Reminders section that used to sit here: that one
              restated the reminders tab without being able to tick anything
              off, and left the right half of a tablet empty while doing it. */}
          {isTablet && (
            <View style={styles.panelRow}>
              <TabletChecklist onSeeAll={() => navigation.navigate('RemindersTab')} />
              <TabletWeekBars />
            </View>
          )}

          {/* A phone has no room for the two panels side by side, so it keeps
              the reminder cards. Heading and all, the section is only here when
              it has something to say — an empty one is a line of furniture
              reading "nothing here". Jump Back In already works this way. */}
          {!isTablet && upcomingReminders.length > 0 && (
            <>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionLabel, { color: t.muted }]}>UPCOMING REMINDERS</Text>
                <TouchableOpacity onPress={() => navigation.navigate('RemindersTab')}>
                  <Text style={[styles.seeAll, { color: t.accentLight }]}>See all</Text>
                </TouchableOpacity>
              </View>
              {upcomingReminders.map((r) => {
                // Repeating reminders aren't "urgent" — they just recur, so they
                // get the neutral Personal colour, not the red/amber/green scale.
                const urgency = r.repeating
                  ? { color: colors.teal, bg: colors.tealBg }
                  : urgencyStyle(r.dueDate);
                return (
                  <View
                    key={r.id}
                    style={[
                      styles.reminderCard,
                      { backgroundColor: t.card, borderWidth: 1, borderColor: t.cardBorder },
                    ]}
                  >
                    <View
                      style={[
                        styles.reminderAccent,
                        { backgroundColor: reminderAccentColor(r.category) },
                      ]}
                    />
                    <View style={styles.reminderBody}>
                      <View style={styles.reminderTopRow}>
                        <Text style={[styles.reminderTitle, { color: t.onCard }]} numberOfLines={1}>
                          {r.title}
                        </Text>
                        <View style={[styles.reminderPill, { backgroundColor: urgency.bg }]}>
                          <Text style={[styles.reminderPillText, { color: urgency.color }]}>
                            {r.repeating
                              ? 'Daily'
                              : formatDayLeftLabel(r.dueDate).replace(' left', '')}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.reminderDivider, { backgroundColor: t.cardBorder }]} />
                      <Text style={[styles.reminderDue, { color: t.onCardMuted }]}>
                        {r.repeating
                          ? `Every day at ${formatTimeOfDay(r.dueDate)}`
                          : `Due on ${formatShortDate(r.dueDate)}`}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </>
          )}

          {isTablet && (
            <TabletJumpBackIn
              label="JUMP BACK IN"
              onOpen={(target) =>
                navigation.navigate('SubjectsTab', {
                  screen: 'Lesson',
                  params: { subjectName: target.subjectName, lessonId: target.lessonId },
                })
              }
            />
          )}

          <Text style={[styles.sectionLabel, { color: t.muted, marginTop: spacing.xxl }]}>
            STUDY STATS
          </Text>
          {isTablet ? (
            <TabletStudyStats
              onPressBreakdown={() => navigation.navigate('StudyBreakdown')}
              onPressCalendar={() => navigation.navigate('StudyCalendar')}
            />
          ) : (
            <>
              <StudyTotalsCard onPressDetails={() => navigation.navigate('StudyBreakdown')} />
              <WeeklyStudyCard onPressDetails={() => navigation.navigate('StudyCalendar')} />
            </>
          )}
        </View>
      </Animated.ScrollView>

      {/* ---- Collapsed header: fades in once the hero has scrolled past ---- */}
      {isTablet && (
        <Animated.View
          pointerEvents={stickyOn ? 'auto' : 'none'}
          style={[styles.sticky, { opacity: stickyOpacity, transform: [{ translateY: stickySlide }] }]}
        >
          <LinearGradient
            colors={t.tileGradient}
            locations={TILE_GRADIENT_STOPS(true)}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.stickyInner, { paddingTop: insets.top + spacing.md }]}
          >
            <View style={styles.stickyTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.stickyGreeting, { color: t.onTile }]} numberOfLines={1}>
                  {timeGreeting()}, {firstNameOf(profile?.full_name)}
                </Text>
                <Text style={[styles.stickySub, { color: t.onTileMuted }]} numberOfLines={1}>
                  {formatHeaderDate()} · {classesLeft} {classesLeft === 1 ? 'class' : 'classes'} left
                </Text>
              </View>
              <Pressable
                onPress={() => navigation.navigate('ProfileTab')}
                hitSlop={8}
                style={({ pressed }) => pressed && styles.slotPressed}
              >
                <Avatar initials={initialsOf(profile?.full_name, email)} size={42} />
              </Pressable>
            </View>
            <View style={styles.stickyDays}>
              {calendarDays.map((d) => {
                const isToday = d.getDate() === todayDate && d.getMonth() === now.getMonth();
                return (
                  <View
                    key={d.toISOString()}
                    style={[
                      styles.stickyDay,
                      // Same reason as the rail tiles: a dark fill disappears
                      // into the dark end of the gradient.
                      { backgroundColor: withAlpha(t.onTile, 0.1) },
                      isToday && styles.stickyDayOn,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stickyDayText,
                        { color: t.onTileMuted },
                        isToday && styles.stickyDayTextOn,
                      ]}
                    >
                      {d.getDate()}
                    </Text>
                  </View>
                );
              })}
            </View>
          </LinearGradient>
        </Animated.View>
      )}

      <WidgetSettingsSheet visible={widgetSheetOpen} onClose={() => setWidgetSheetOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingBottom: spacing.xxxl },
  overscrollPatch: { height: 600, marginTop: -600 },
  tile: {
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    // No edge line along the lip — depth comes purely from a soft drop shadow,
    // so the tile reads as sitting above the page rather than being outlined on it.
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.5,
    shadowRadius: 28,
    elevation: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  greeting: { color: '#FFFFFF', fontSize: 26, fontWeight: '800' },
  dateLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  widgetStrip: { gap: spacing.md, marginBottom: spacing.xl },
  // --- Tablet hero ---
  heroRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  heroRail: { width: 212, gap: spacing.md },
  railTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    // Three of these stack to the hero card's height, so they are sized by the
    // row rather than by a minimum of their own.
    minHeight: 56,
  },
  railTileTall: { flexDirection: 'column', justifyContent: 'center', gap: spacing.sm },
  railLeading: { width: 30, alignItems: 'center' },
  railText: { flex: 1 },
  railTextTall: { alignItems: 'center' },
  railValue: { fontSize: 28, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6 },
  railValueTall: { fontSize: 38, lineHeight: 42, textAlign: 'center' },
  railLabel: { fontSize: 11.5, lineHeight: 14, fontWeight: '700', marginTop: 2 },
  railLabelTall: { textAlign: 'center' },
  // --- Tablet schedule + reminders ---
  scheduleColumns: { flexDirection: 'row', gap: spacing.md },
  scheduleColumn: { flex: 1 },
  dayEnd: {
    flex: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 17,
    paddingHorizontal: spacing.lg,
  },
  dayEndText: { fontSize: 15, fontWeight: '700' },
  columnLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: spacing.md,
  },
  panelRow: {
    flexDirection: 'row',
    gap: spacing.md,
    // Jump Back In's heading below already carries spacing.xxl, and the last
    // class card above leaves spacing.md: this makes up the difference so the
    // row sits in the middle of two equal gaps.
    marginTop: spacing.xxl - spacing.md,
    marginBottom: 0,
  },
  // --- Collapsed sticky header ---
  sticky: { position: 'absolute', top: 0, left: 0, right: 0 },
  stickyInner: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: radii.lg,
    borderBottomRightRadius: radii.lg,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 14,
  },
  stickyTop: { flexDirection: 'row', alignItems: 'center' },
  stickyGreeting: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  stickySub: { fontSize: 12, fontWeight: '700', marginTop: 3 },
  stickyDays: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  stickyDay: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: radii.md,
  },
  stickyDayOn: { backgroundColor: '#FFFFFF' },
  stickyDayText: { fontSize: 14, fontWeight: '800' },
  stickyDayTextOn: { color: '#111111' },
  statRow: { flexDirection: 'row', gap: spacing.md },
  bareSlot: { flex: 1 },
  emptySlot: { flex: 1 },
  slotPressed: { opacity: 0.82 },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(10, 8, 18, 0.55)',
    borderRadius: radii.lg,
    paddingVertical: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 118,
  },
  flameWrap: {
    height: 44,
    justifyContent: 'flex-end',
    marginBottom: -12,
  },
  statNumber: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  statNumberBig: { fontSize: 34 },
  statLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '700', textAlign: 'center' },
  calendarPill: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: radii.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  calendarDay: { flex: 1, alignItems: 'center' },
  calendarDateWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarToday: { backgroundColor: '#111111' },
  calendarDate: { color: '#1A1A1A', fontSize: 15, fontWeight: '700' },
  calendarDatePast: { color: '#B9B9C2' },
  calendarDateToday: { color: '#FFFFFF' },
  dotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 10,
    marginTop: 2,
    gap: 3,
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dotPlusWrap: {
    height: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotPlus: { color: '#8A8A93', fontSize: 11, fontWeight: '800', lineHeight: 11 },
  baseContent: { paddingHorizontal: spacing.xl, paddingTop: spacing.xxl },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: spacing.md,
  },
  emptyText: { fontSize: 14, marginBottom: spacing.xl },
  reminderCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  reminderAccent: { width: 4, alignSelf: 'stretch', borderRadius: 2, marginRight: spacing.md },
  reminderBody: { flex: 1 },
  reminderTopRow: { flexDirection: 'row', alignItems: 'center' },
  reminderTitle: {
    flex: 1,
    color: colors.textPrimary,
    fontWeight: '700',
    fontSize: 15,
    marginRight: spacing.sm,
  },
  reminderPill: {
    backgroundColor: colors.dangerBg,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  reminderPillText: { color: colors.danger, fontWeight: '800', fontSize: 12 },
  reminderDivider: { height: 1, borderRadius: 1, marginVertical: spacing.sm },
  reminderDue: { fontSize: 12, fontWeight: '600' },
  timelineRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  timelineTime: {
    width: 52,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  timelineCard: {
    flex: 1,
    // Squarer than the cards elsewhere on the page: a schedule reads as a
    // column of blocks, and the softer corner made each lesson float.
    borderRadius: 10,
    padding: spacing.lg,
  },
  timelineName: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  timelineDivider: { height: 1, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.28)', marginVertical: spacing.sm },
  timelineMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  timelineMetaLine: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
  },
  timelineMeta: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '600' },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xxl,
  },
  seeAll: { color: colors.purpleLight, fontWeight: '700', fontSize: 14 },
});
