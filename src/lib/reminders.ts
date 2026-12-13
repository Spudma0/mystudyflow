import { Reminder } from '../types';

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Whether a reminder counts as done *right now*.
 *
 * A one-off is done once and for all. A repeating one is only done for the day
 * it was ticked: `done` on its own would retire a daily reminder permanently
 * the first time it was ticked off, which is the opposite of repeating.
 *
 * A repeating reminder ticked before this was tracked has no completion date,
 * so it comes back — the right call, since the alternative is leaving it
 * retired forever with nothing recording when that was decided.
 */
export function isReminderDone(reminder: Reminder, now: Date = new Date()): boolean {
  if (!reminder.done) return false;
  if (!reminder.repeating) return true;
  if (!reminder.completedAt) return false;
  return sameDay(new Date(reminder.completedAt), now);
}
