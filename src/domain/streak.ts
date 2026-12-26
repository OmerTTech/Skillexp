import { XP } from './game.ts';
import type { ActivityEvent } from './types.ts';

/** A day where the learner is, as YYYY-MM-DD. */
export const dayKey = (at: number | Date): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Noon, so that a change to summer time never skips or repeats a day. */
const shift = (key: string, days: number) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y!, m! - 1, d! + days, 12)); };
export const lastDays = (n: number, now = Date.now()): string[] => Array.from({ length: n }, (_, i) => shift(dayKey(now), i - n + 1));

const STEPS = new Set<ActivityEvent['kind']>(['learn', 'complete', 'practice', 'review', 'evidence']);
/** Days with at least one small step. Ticking off what was known before is no step, and neither is something taken back. */
export function activeDays(events: ActivityEvent[]): Set<string> {
  const undone = new Set(events.flatMap((e) => (e.undoes ? [e.undoes] : [])));
  return new Set(events.filter((e) => STEPS.has(e.kind) && !e.undoes && !undone.has(e.id) && e.xp >= 0 && !e.id.startsWith('fix-') && !(e.kind === 'complete' && e.xp === XP.known)).map((e) => dayKey(e.at)));
}

export interface Streak { current: number; best: number; today: boolean }
/** Days in a row. Today may still be open: until it ends, yesterday's streak stands. */
export function streakOf(days: ReadonlySet<string>, now = Date.now()): Streak {
  const today = dayKey(now), run = (from: string) => { let n = 0; for (let d = from; days.has(d); d = shift(d, -1)) n++; return n; };
  // A run is only counted from its last day, so each day is looked at once.
  const best = [...days].reduce((b, d) => (days.has(shift(d, 1)) ? b : Math.max(b, run(d))), 0);
  return { current: run(days.has(today) ? today : shift(today, -1)), best, today: days.has(today) };
}
/** Days on which both did something. */
export const together = (a: ReadonlySet<string>, b: ReadonlySet<string>): Set<string> => new Set([...a].filter((d) => b.has(d)));
