import type { MapProgress, NodeProgress, SkillMap, SkillNode, Status, Tier } from './types.ts';
import { childIndex } from './tree.ts';
import { bestScore, PROVEN } from './tries.ts';

/** Optional skills never hold a parent back: they weigh nothing unless there is nothing else. */
export const WEIGHTS: Record<Tier, number> = { core: 3, recommended: 1, optional: 0 };
/** Days until a completed skill is offered for review. It is an offer: nothing is lost by waiting. */
export const REVIEW_DAYS = [7, 21, 60, 180];
/** A level counts as passed at this share of its core skills. */
export const LEVEL_PASS = 70;
/** A prerequisite with branches is good enough at this point. */
export const PREREQ_PASS = 80;
const DAY = 86_400_000;

export const emptyProgress = (): NodeProgress => ({ learned: 0, reviews: 0, evidence: [] });

export interface NodeEval {
  pct: number;
  status: Status;
  /** Ids of unmet prerequisites, own or inherited from a parent. */
  missing: string[];
  /** Set when the node waits for an earlier level. */
  waitsLevel?: number;
  /** Number of descendants inside the active level. */
  size: number;
  crowns: 0 | 1 | 2 | 3;
}
export interface MapEval {
  nodes: Map<string, NodeEval>;
  levels: number[];
  unlocked: number;
}

export const reviewDue = (p: NodeProgress | undefined, now: number): boolean => {
  if (!p?.completedAt) return false;
  if ((p.weakAt ?? 0) >= Math.max(p.completedAt, p.reviewedAt ?? 0)) return true;
  const wait = REVIEW_DAYS[Math.min(p.reviews, REVIEW_DAYS.length - 1)]!;
  return now - Math.max(p.completedAt, p.reviewedAt ?? 0) > wait * DAY;
};

/** 1: finished. 2: also practised. 3: also reviewed later, backed by evidence or proven by a practice answer with a high score. */
export const crownsOf = (p: NodeProgress | undefined): 0 | 1 | 2 | 3 => {
  if (!p?.completedAt) return 0;
  const extra = (p.practicedAt ? 1 : 0) + (p.reviews > 0 || p.evidence.length > 0 || bestScore(p) >= PROVEN ? 1 : 0);
  return (1 + extra) as 1 | 2 | 3;
};

/** How much the claim "I know this" is backed up. Separate from learning progress and self-assessment. */
export const confidenceOf = (p: NodeProgress | undefined): number => {
  if (!p) return 0;
  const evidence = p.evidence.reduce((s, e) => s + ({ certificate: 40, exam: 40, project: 30, experience: 20, link: 15 })[e.kind], 0);
  return Math.min(100, (p.practicedAt ? 35 : 0) + Math.min(30, p.reviews * 15) + evidence);
};

/**
 * Deterministic and explainable: a skill without branches reports the learner's own progress,
 * a skill with branches is the weighted mean of its children. Completing a parent sets only that parent.
 */
export function evaluate(map: SkillMap, progress: MapProgress, now = Date.now()): MapEval {
  const index = childIndex(map);
  const top = map.levels.length - 1;
  const own = (n: SkillNode): number => {
    const p = progress[n.id];
    return p?.completedAt ? 100 : p?.practicedAt ? 90 : (p?.learned ?? 0);
  };
  const isBranch = (n: SkillNode) => index.has(n.id);

  const sums = map.levels.map(() => [0, 0] as [number, number]);
  const covered = (n: SkillNode, done: boolean): void => {
    const d = done || !!progress[n.id]?.completedAt;
    const kids = index.get(n.id);
    if (!kids && n.id !== map.rootId) {
      const s = sums[n.level]!;
      const w = WEIGHTS[n.tier];
      s[0] += w * (d ? 100 : own(n));
      s[1] += w;
    }
    kids?.forEach((k) => covered(k, d));
  };
  covered(map.nodes[map.rootId]!, false);
  const levels = sums.map(([a, b]) => (b ? Math.round(a / b) : 0));
  let unlocked = 0;
  while (unlocked < top && (levels[unlocked]! >= LEVEL_PASS || sums[unlocked]![1] === 0)) unlocked++;
  unlocked = Math.max(unlocked, Math.min(map.openLevel ?? 0, top));

  const pcts = new Map<string, { pct: number; size: number }>();
  const measure = (n: SkillNode): { pct: number; size: number } => {
    const kids = (index.get(n.id) ?? []).map((k) => ({ k, r: measure(k) }));
    const size = kids.reduce((s, x) => s + 1 + x.r.size, 0);
    let pct = own(n);
    // Skills above the open level are the next chapter, not a debt.
    const counted = kids.filter((x) => x.k.level <= unlocked);
    const use = counted.length ? counted : kids;
    if (use.length && pct < 100) {
      const flat = use.every((x) => WEIGHTS[x.k.tier] === 0);
      const w = (x: (typeof use)[number]) => (flat ? 1 : WEIGHTS[x.k.tier]);
      pct = Math.round(use.reduce((s, x) => s + w(x) * x.r.pct, 0) / use.reduce((s, x) => s + w(x), 0));
    }
    const r = { pct, size };
    pcts.set(n.id, r);
    return r;
  };
  measure(map.nodes[map.rootId]!);

  const nodes = new Map<string, NodeEval>();
  const met = (id: string) => {
    const n = map.nodes[id];
    if (!n) return true;
    const pct = pcts.get(id)?.pct ?? 0;
    return isBranch(n) ? pct >= PREREQ_PASS : pct >= 100;
  };
  const visit = (n: SkillNode, inherited: string[]) => {
    const p = progress[n.id];
    const { pct, size } = pcts.get(n.id)!;
    const missing = [...new Set([...inherited, ...n.prereqs.filter((id) => !met(id))])];
    const waits = n.level > unlocked;
    const status: Status = p?.completedAt
      ? reviewDue(p, now) ? 'review' : 'completed'
      : p?.practicedAt ? 'practiced'
      : pct > 0 || p?.startedAt ? 'learning'
      : missing.length || waits ? 'locked' : 'available';
    nodes.set(n.id, { pct, size, status, missing, crowns: crownsOf(p), ...(waits ? { waitsLevel: n.level } : {}) });
    index.get(n.id)?.forEach((k) => visit(k, missing));
  };
  visit(map.nodes[map.rootId]!, []);
  return { nodes, levels, unlocked };
}

/** Remaining effort as an honest range: skills without branches that still count. */
export function remainingHours(map: SkillMap, ev: MapEval, upToLevel = map.levels.length - 1): [number, number] {
  const index = childIndex(map);
  let lo = 0, hi = 0;
  const walk = (n: SkillNode) => {
    const e = ev.nodes.get(n.id)!;
    if (e.crowns > 0) return;
    const kids = index.get(n.id);
    if (kids) return kids.forEach(walk);
    if (n.id === map.rootId || n.tier === 'optional' || n.level > upToLevel) return;
    lo += n.hours[0] * (1 - e.pct / 100);
    hi += n.hours[1] * (1 - e.pct / 100);
  };
  walk(map.nodes[map.rootId]!);
  return [Math.round(lo), Math.round(hi)];
}

/** A short list of sensible next steps: finish what is open, then due reviews, then core skills in order. */
export function nextSteps(map: SkillMap, ev: MapEval, limit = 3): SkillNode[] {
  const index = childIndex(map);
  const out: { n: SkillNode; rank: number; seq: number }[] = [];
  let seq = 0;
  const walk = (n: SkillNode, done: boolean) => {
    const e = ev.nodes.get(n.id)!;
    seq++;
    if (e.status === 'review') out.push({ n, rank: 1, seq });
    const kids = index.get(n.id);
    if (!kids && n.id !== map.rootId && !done) {
      if (e.status === 'learning' || e.status === 'practiced') out.push({ n, rank: 0, seq });
      else if (e.status === 'available' && n.tier !== 'optional') out.push({ n, rank: 2 + n.level + (n.tier === 'core' ? 0 : 0.5), seq });
    }
    kids?.forEach((k) => walk(k, done || e.crowns > 0));
  };
  walk(map.nodes[map.rootId]!, false);
  return out.sort((a, b) => a.rank - b.rank || a.seq - b.seq).slice(0, limit).map((x) => x.n);
}

/** What opens after the steps of today: locked skills in the order they will be reached. */
export function comingUp(map: SkillMap, ev: MapEval, limit = 3): SkillNode[] {
  const index = childIndex(map), out: { n: SkillNode; seq: number }[] = [];
  let seq = 0;
  const walk = (n: SkillNode) => {
    const kids = index.get(n.id);
    seq++;
    if (!kids && n.id !== map.rootId && n.tier !== 'optional' && ev.nodes.get(n.id)!.status === 'locked') out.push({ n, seq });
    kids?.forEach(walk);
  };
  walk(map.nodes[map.rootId]!);
  return out.sort((a, b) => a.n.level - b.n.level || a.seq - b.seq).slice(0, limit).map((x) => x.n);
}

/** Days until the target day and the weekly hours it takes to get there. Undefined without a date. */
export function towards(due: string | undefined, [lo, hi]: [number, number], now = new Date()): { days: number; hours: [number, number] } | undefined {
  const [y, m, d] = (due ?? '').split('-').map(Number);
  if (!y || !m || !d) return undefined;
  // Compared as calendar days, so a clock change in between does not cost a day.
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  const weeks = Math.max(days, 1) / 7;
  return { days, hours: [Math.min(lo, Math.ceil(lo / weeks)), Math.min(hi, Math.ceil(hi / weeks))] };
}
