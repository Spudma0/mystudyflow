import { StudySession, SubjectData } from '../types';

/**
 * Derivations over logged study sessions, for the tablet home screen's stats
 * panels. Everything here is pure: it takes the store's `bySubject` map and a
 * colour lookup, and returns plain data the views can render.
 *
 * A session is attributed to the day it *ended*, matching WeeklyStudyCard — a
 * session that runs past midnight counts for the day the work finished.
 */

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Monday of the week containing `d`. Weeks run Mon–Sun. */
export function mondayOf(d: Date): Date {
  const start = startOfDay(d);
  // getDay(): 0=Sun … 6=Sat. Sunday belongs to the week that began six days ago.
  const back = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - back);
  return start;
}

export function allSessionsOf(bySubject: Record<string, SubjectData>): StudySession[] {
  return Object.values(bySubject).flatMap((d) => d.studySessions);
}

export interface DaySlice {
  subject: string;
  color: string;
  seconds: number;
}

export interface DayBar {
  date: Date;
  total: number;
  /** Largest subject first, so the stack reads consistently across days. */
  slices: DaySlice[];
}

type ColorOf = (subject: string) => string;

/**
 * Seven days of study, Mon–Sun, each split by subject.
 * `weekOffset` of -1 is last week.
 */
export function weekBars(
  bySubject: Record<string, SubjectData>,
  colorOf: ColorOf,
  weekOffset = 0,
  now: Date = new Date()
): DayBar[] {
  const monday = mondayOf(now);
  monday.setDate(monday.getDate() + weekOffset * 7);

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

  const keyed = new Map<string, Map<string, number>>();
  Object.entries(bySubject).forEach(([subject, data]) => {
    data.studySessions.forEach((s) => {
      const k = dayKey(new Date(s.endedAt));
      const forDay = keyed.get(k) ?? new Map<string, number>();
      forDay.set(subject, (forDay.get(subject) ?? 0) + s.durationSec);
      keyed.set(k, forDay);
    });
  });

  // Stack order is fixed across the week by each subject's weekly total, not by
  // its size on the day. Sorting per day would shuffle the colour bands from
  // column to column, which makes the chart much harder to read along.
  const weekRank = new Map<string, number>();
  keyed.forEach((forDay, key) => {
    if (!days.some((d) => dayKey(d) === key)) return;
    forDay.forEach((seconds, subject) =>
      weekRank.set(subject, (weekRank.get(subject) ?? 0) + seconds)
    );
  });

  return days.map((date) => {
    const forDay = keyed.get(dayKey(date));
    const slices: DaySlice[] = forDay
      ? Array.from(forDay.entries())
          .filter(([, seconds]) => seconds > 0)
          .map(([subject, seconds]) => ({ subject, color: colorOf(subject), seconds }))
          .sort(
            (a, b) =>
              (weekRank.get(b.subject) ?? 0) - (weekRank.get(a.subject) ?? 0) ||
              a.subject.localeCompare(b.subject)
          )
      : [];
    return { date, total: slices.reduce((sum, x) => sum + x.seconds, 0), slices };
  });
}

/** Total seconds logged in the half-open range [from, to). */
export function totalBetween(
  bySubject: Record<string, SubjectData>,
  from: number,
  to: number
): number {
  return allSessionsOf(bySubject)
    .filter((s) => s.endedAt >= from && s.endedAt < to)
    .reduce((sum, s) => sum + s.durationSec, 0);
}

/**
 * This week's total against the same stretch of last week.
 *
 * The comparison is like-for-like: on a Wednesday it weighs Mon–Wed against
 * last Mon–Wed, not against a whole finished week, so the figure can't look
 * like a collapse simply because the week is young.
 */
export function weekOnWeek(
  bySubject: Record<string, SubjectData>,
  now: Date = new Date()
): { thisWeek: number; lastWeekToDate: number; delta: number; daysElapsed: number } {
  const monday = mondayOf(now);
  const lastMonday = new Date(monday);
  lastMonday.setDate(monday.getDate() - 7);

  // Days of the current week that have begun, today included.
  const daysElapsed = Math.floor((startOfDay(now).getTime() - monday.getTime()) / 86400000) + 1;

  const cutoff = new Date(monday);
  cutoff.setDate(monday.getDate() + daysElapsed);
  const lastCutoff = new Date(lastMonday);
  lastCutoff.setDate(lastMonday.getDate() + daysElapsed);

  const thisWeek = totalBetween(bySubject, monday.getTime(), cutoff.getTime());
  const lastWeekToDate = totalBetween(bySubject, lastMonday.getTime(), lastCutoff.getTime());
  return { thisWeek, lastWeekToDate, delta: thisWeek - lastWeekToDate, daysElapsed };
}

export function longestSession(
  bySubject: Record<string, SubjectData>
): { seconds: number; subject: string; endedAt: number } | null {
  let best: StudySession | null = null;
  allSessionsOf(bySubject).forEach((s) => {
    if (!best || s.durationSec > best.durationSec) best = s;
  });
  if (!best) return null;
  const found: StudySession = best;
  return { seconds: found.durationSec, subject: found.subjectName, endedAt: found.endedAt };
}

/**
 * The longest run of consecutive studied days ever recorded.
 *
 * Reads the same day set the live streak is counted from, so the two can never
 * disagree — nothing extra is stored.
 */
export function bestStreak(bySubject: Record<string, SubjectData>): number {
  const days = new Set(allSessionsOf(bySubject).map((s) => dayKey(new Date(s.endedAt))));
  if (days.size === 0) return 0;

  // Walking a Set of "y-m-d" strings can't tell adjacency, so sort the real days.
  const sorted = Array.from(days)
    .map((k) => {
      const [y, m, d] = k.split('-').map(Number);
      return new Date(y, m, d).getTime();
    })
    .sort((a, b) => a - b);

  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    const gapDays = Math.round((sorted[i] - sorted[i - 1]) / 86400000);
    run = gapDays === 1 ? run + 1 : 1;
    if (run > best) best = run;
  }
  return best;
}

export interface TopicTotal {
  topic: string;
  subject: string;
  color: string;
  seconds: number;
}

/** Study time per topic across every subject, biggest first. */
export function topTopics(
  bySubject: Record<string, SubjectData>,
  colorOf: ColorOf,
  limit = 5
): TopicTotal[] {
  const totals = new Map<string, TopicTotal>();
  Object.entries(bySubject).forEach(([subject, data]) => {
    data.studySessions.forEach((s) => {
      const topic = s.topic?.trim() || 'General';
      // Topic names repeat across subjects, so the key has to carry both.
      const key = `${subject}\u0000${topic}`;
      const current = totals.get(key);
      if (current) current.seconds += s.durationSec;
      else totals.set(key, { topic, subject, color: colorOf(subject), seconds: s.durationSec });
    });
  });
  return Array.from(totals.values())
    .filter((x) => x.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, limit);
}

export interface SubjectTotal {
  name: string;
  color: string;
  seconds: number;
}

/** Per-subject totals, biggest first. Optionally limited to a time range. */
export function subjectTotals(
  bySubject: Record<string, SubjectData>,
  colorOf: ColorOf,
  from?: number,
  to?: number
): SubjectTotal[] {
  return Object.entries(bySubject)
    .map(([name, data]) => ({
      name,
      color: colorOf(name),
      seconds: data.studySessions
        .filter((s) => (from === undefined || s.endedAt >= from) && (to === undefined || s.endedAt < to))
        .reduce((sum, s) => sum + s.durationSec, 0),
    }))
    .filter((x) => x.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds);
}

export interface HeatCell {
  date: Date;
  seconds: number;
  /** 0 (nothing) to 4 (a long day), for the colour ramp. */
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * `weeks` columns of seven days, ending with the week containing today.
 * Levels are relative to the busiest day on show, so the ramp always uses its
 * full range rather than being flattened by one unusual session.
 */
export function heatmapColumns(
  bySubject: Record<string, SubjectData>,
  weeks: number,
  now: Date = new Date()
): HeatCell[][] {
  const perDay = new Map<string, number>();
  allSessionsOf(bySubject).forEach((s) => {
    const k = dayKey(new Date(s.endedAt));
    perDay.set(k, (perDay.get(k) ?? 0) + s.durationSec);
  });

  const firstMonday = mondayOf(now);
  firstMonday.setDate(firstMonday.getDate() - (weeks - 1) * 7);

  const columns: HeatCell[][] = [];
  let max = 0;
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(firstMonday);
      date.setDate(firstMonday.getDate() + w * 7 + d);
      const seconds = perDay.get(dayKey(date)) ?? 0;
      if (seconds > max) max = seconds;
      col.push({ date, seconds, level: 0 });
    }
    columns.push(col);
  }

  if (max > 0) {
    columns.forEach((col) =>
      col.forEach((cell) => {
        if (cell.seconds <= 0) return;
        const share = cell.seconds / max;
        cell.level = share > 0.75 ? 4 : share > 0.5 ? 3 : share > 0.25 ? 2 : 1;
      })
    );
  }
  return columns;
}
