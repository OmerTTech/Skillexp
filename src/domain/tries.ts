import type { Attempts, NodeProgress, Practice, SkillMap, Text, Try } from './types.ts';

/** What an answer is marked for, and how much each part is worth. Together 100. */
export const PARTS = { right: 40, full: 25, why: 20, exact: 15 } as const;
export type Part = keyof typeof PARTS;
export const PART_KEYS = Object.keys(PARTS) as Part[];
export interface Loss { part: Part; points: number; what: string }
export interface Marks { score: number; parts: Record<Part, number>; losses: Loss[] }

/**
 * The score is counted here and not by the model: 100 less every point that was taken away for a named reason.
 * So 73 means exactly the losses listed beside it, and no part can lose more than it is worth.
 */
export function marksOf(list: Loss[]): Marks {
  const parts: Record<Part, number> = { ...PARTS }, losses: Loss[] = [];
  for (const l of list) {
    const points = Math.min(Math.round(l.points), parts[l.part]);
    if (points <= 0) continue;
    parts[l.part] -= points; losses.push({ ...l, points });
  }
  return { score: PART_KEYS.reduce((s, k) => s + parts[k], 0), parts, losses };
}

/** Short, stable and the same on every device. Not for secrets. */
export function hash(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** The text as it was first written, so that a later translation changes nothing. */
const first = (map: SkillMap, x: Text) => (typeof x === 'string' ? x : (x as Record<string, string>)[map.lang] ?? Object.values(x)[0] ?? '');

/** Names a written task. Two copies of a map may each have got other tasks under the same id, so the words count too. */
export const taskKey = (map: SkillMap, p: Practice): string => `${p.id.slice(0, 40)}~${hash(first(map, p.detail))}`;
/** The same for every copy of one map. Maps from a link all begin with "n0", so their name has to help. */
export const rootKey = (map: SkillMap): string => (/^n\d*$/.test(map.rootId) ? `${map.rootId}~${hash(first(map, map.title))}` : map.rootId);

/** The higher score wins; of two equal ones the earlier. */
export const better = (a: Try | undefined, b: Try | undefined): Try | undefined => (!a || !b ? a ?? b : b.score > a.score || (b.score === a.score && b.at < a.at) ? b : a);
export const bestScore = (p: NodeProgress | undefined): number => Object.values(p?.tries ?? {}).reduce((m, a) => Math.max(m, a.best?.score ?? 0), 0);
/** A practice answer from here on proves the skill as well as a review does. */
export const PROVEN = 90;

export function mergeTries(a: Record<string, Attempts> | undefined, b: Record<string, Attempts> | undefined): Record<string, Attempts> | undefined {
  if (!a || !b) return a ?? b;
  const out = { ...a };
  for (const [k, y] of Object.entries(b)) {
    const x = out[k], best = better(x?.best, y.best), last = !x?.last || (y.last && y.last.at > x.last.at) ? y.last : x.last, hint = x?.hint ?? y.hint;
    out[k] = { ...(best ? { best } : {}), ...(last ? { last } : {}), ...(hint ? { hint } : {}) };
  }
  return out;
}

export interface Rival { handle: string; name: string; score: number; answer: string; at: number; /** Against the own best answer. */ verdict?: { wins: boolean; reason: string } | undefined }
export interface Place { place: number; me: boolean; who?: Rival; best: Try; /** Same score as the own best answer. */ tied: boolean }
/**
 * Best score first. A friend with the same score as the own one stands above or below by the verdict on the two answers,
 * and until there is one, by who reached it first.
 */
export function ranking(mine: Try | undefined, rivals: Rival[]): Place[] {
  const above = (r: Rival) => (mine && r.score === mine.score ? (r.verdict ? !r.verdict.wins : r.at < mine.at) : false);
  const rows = [...rivals.map((r) => ({ me: false, who: r, best: { score: r.score, answer: r.answer, at: r.at }, tied: r.score === mine?.score })), ...(mine ? [{ me: true, best: mine, tied: false }] : [])];
  const step = (x: (typeof rows)[number]) => (x.me ? 1 : 'who' in x && above(x.who) ? 0 : 2);
  return rows.sort((a, b) => b.best.score - a.best.score || (mine && a.best.score === mine.score ? step(a) - step(b) : 0) || a.best.at - b.best.at).map((x, i) => ({ ...x, place: i + 1 }));
}
