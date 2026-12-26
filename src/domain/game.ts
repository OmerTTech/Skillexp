import type { ActivityEvent, MapProgress, SkillMap, SkillNode } from './types.ts';
import { ancestorsOf, childrenOf } from './tree.ts';
import { crownsOf, evaluate } from './progress.ts';
import { activeDays, streakOf } from './streak.ts';

export const XP = { practice: 15, review: 8, chest: 25, evidence: 10, known: 2 } as const;
/** Harder skills are worth more, but one skill never dwarfs the rest. */
export const completionXp = (map: SkillMap, node: SkillNode): number =>
  childrenOf(map, node.id).length ? 20 : Math.min(60, 10 + Math.round((node.hours[0] + node.hours[1]) / 2) * 4);

const STEP = 60;
/** Level n starts at 60 * n(n-1)/2 XP: early levels are quick, later ones take longer. */
export const levelStart = (level: number): number => (STEP * level * (level - 1)) / 2;
export function levelOf(xp: number): { level: number; into: number; span: number } {
  const safe = Math.max(0, xp);
  const level = Math.floor((1 + Math.sqrt(1 + (8 * safe) / STEP)) / 2);
  return { level, into: safe - levelStart(level), span: STEP * level };
}
export const totalXp = (events: ActivityEvent[]): number => events.reduce((s, e) => s + e.xp, 0);

/** Every badge grows: the numbers are what each next step of it asks for. */
const TIERS = {
  skills: [1, 10, 25, 50, 100, 250], streak: [3, 7, 14, 30, 100, 365], branches: [1, 5, 15, 40], maps: [1, 3, 10], practice: [1, 10, 30, 100],
  gold: [1, 10, 30, 100], reviews: [5, 25, 100], proof: [1, 5, 20], chests: [1, 10, 40],
} as const;
export type BadgeId = keyof typeof TIERS;
export const BADGES = Object.keys(TIERS) as [BadgeId, ...BadgeId[]];
/** `goal` is missing once the last step is reached. */
export interface Badge { id: BadgeId; have: number; tier: number; tiers: number; from: number; goal?: number }

export function badges(maps: SkillMap[], progress: Record<string, MapProgress>, events: ActivityEvent[], chests: number, now = Date.now()): Badge[] {
  const all = maps.flatMap((m) => Object.entries(progress[m.id] ?? {}).filter(([id]) => m.nodes[id]).map(([, p]) => p));
  let branches = 0, whole = 0;
  for (const m of maps) {
    const own = progress[m.id];
    if (!own || !Object.values(own).some((p) => p.completedAt && !p.known)) continue;
    // Something in it must have been learned here. A branch that was known from the start is no achievement.
    const ev = evaluate(m, own, now), worked = new Set(Object.entries(own).filter(([id, p]) => p.completedAt && !p.known && m.nodes[id]).flatMap(([id]) => [id, ...ancestorsOf(m, id).map((x) => x.id)]));
    for (const id of worked) if (childrenOf(m, id).length && ev.nodes.get(id)!.pct === 100) { if (id === m.rootId) whole++; else branches++; }
  }
  const have: Record<BadgeId, number> = {
    skills: all.filter((p) => p.completedAt && !p.known).length, streak: streakOf(activeDays(events), now).best, branches, maps: whole, practice: all.filter((p) => p.practicedAt).length,
    gold: all.filter((p) => crownsOf(p) === 3).length, reviews: all.reduce((s, p) => s + p.reviews, 0), proof: all.reduce((s, p) => s + p.evidence.length, 0), chests,
  };
  return BADGES.map((id) => {
    const steps: readonly number[] = TIERS[id], tier = steps.filter((n) => have[id] >= n).length, goal = steps[tier];
    return { id, have: have[id], tier, tiers: steps.length, from: steps[tier - 1] ?? 0, ...(goal ? { goal } : {}) };
  });
}

/** Net XP per local calendar day, oldest first. */
export function xpByDay(events: ActivityEvent[], days: number, now = Date.now()): { day: Date; xp: number; done: number }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const out = Array.from({ length: days }, (_, i) => {
    const day = new Date(start);
    day.setDate(day.getDate() - (days - 1 - i));
    return { day, xp: 0, done: 0 };
  });
  const slot = new Map(out.map((d) => [d.day.toDateString(), d]));
  for (const e of events) {
    const d = slot.get(new Date(e.at).toDateString());
    if (!d) continue;
    d.xp += e.xp;
    if (e.kind === 'complete') d.done++;
    if (e.kind === 'reopen') d.done--;
  }
  return out.map((d) => ({ ...d, xp: Math.max(0, d.xp), done: Math.max(0, d.done) }));
}
