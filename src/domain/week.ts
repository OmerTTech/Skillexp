import { comingUp, nextSteps, type MapEval } from './progress.ts';
import { childrenOf } from './tree.ts';
import type { MapProgress, NodeProgress, SkillMap, SkillNode } from './types.ts';

/** A day as people see it on their own clock. */
export const dayKey = (d = new Date()): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Monday, 00:00. */
export const weekStart = (now = new Date()): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));

export const minutesOf = (p: NodeProgress | undefined, from = ''): number => Object.entries(p?.time ?? {}).reduce((s, [d, m]) => (d >= from ? s + m : s), 0);

export interface Week { done: SkillNode[]; next: SkillNode[]; /** Estimated hours of both together. */ hours: number; /** Minutes measured since Monday. */ minutes: number }
const middle = (n: SkillNode) => (n.hours[0] + n.hours[1]) / 2;
const REVIEW_HOURS = 0.25;

/** As many of the next skills as fit into the hours of one week. What was learned since Monday counts, what was only ticked off as known does not. */
export function weekPlan(map: SkillMap, ev: MapEval, progress: MapProgress, weekly: number, now = new Date()): Week {
  const monday = weekStart(now).getTime(), from = dayKey(weekStart(now));
  const leaf = (n: SkillNode) => !childrenOf(map, n.id).length;
  const done = Object.values(map.nodes).filter((n) => { const p = progress[n.id]; return n.id !== map.rootId && !!p?.completedAt && !p.known && p.completedAt >= monday && leaf(n); })
    .sort((a, b) => progress[a.id]!.completedAt! - progress[b.id]!.completedAt!);
  let hours = done.reduce((s, n) => s + middle(n), 0);
  const next: SkillNode[] = [];
  for (const n of [...nextSteps(map, ev, 60), ...comingUp(map, ev, 60)]) {
    const e = ev.nodes.get(n.id)!, cost = e.status === 'review' ? REVIEW_HOURS : middle(n) * (1 - e.pct / 100);
    // One skill that is larger than the week still has to be begun.
    if (hours + cost > weekly * 1.1 && (done.length || next.length)) break;
    next.push(n);
    hours += cost;
  }
  return { done, next, hours: Math.round(hours), minutes: Object.values(progress).reduce((s, p) => s + minutesOf(p, from), 0) };
}

/** Estimate and reality for finished skills that were timed. */
export function timed(map: SkillMap, progress: MapProgress): { n: number; hours: [number, number]; minutes: number } {
  const own = Object.values(map.nodes).filter((n) => { const p = progress[n.id]; return !!p?.completedAt && !p.known && minutesOf(p) > 0 && !childrenOf(map, n.id).length; });
  return { n: own.length, hours: [Math.round(own.reduce((s, n) => s + n.hours[0], 0)), Math.round(own.reduce((s, n) => s + n.hours[1], 0))], minutes: own.reduce((s, n) => s + minutesOf(progress[n.id]), 0) };
}
