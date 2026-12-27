import { normalize, type Proposal } from './tree.ts';
import type { Text } from './types.ts';

/** What a program can see in a map without knowing the subject. Whether a skill stands in the right branch is not among it. */
export type Flaw = { kind: 'pattern' } | { kind: 'order'; n: number; all: number } | { kind: 'time'; a: number; b: number; n: number } | { kind: 'repeats'; n: number; names: string[] };
/** Skills below this number say nothing about how the whole was made. */
export const CHECK_FROM = 20;

const plain = (x: Text): string => (typeof x === 'string' ? x : Object.values(x)[0] ?? '');

/** Hours from today to a day, at so many a week. */
export function budget(weekly: number | undefined, due: string | undefined, now = new Date()): number | undefined {
  const [y, m, d] = (due ?? '').split('-').map(Number);
  if (!weekly || !y || !m || !d) return undefined;
  const days = (Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000;
  return days > 0 ? Math.round((days / 7) * weekly) : undefined;
}

/** Looks for the marks of a map that was filled in by a formula. Plain topic lists carry no levels and hours, so they are not judged. */
export function checkMap(list: Proposal[], hours?: number): Flaw[] {
  const groups: Proposal[][] = [], leaves: Proposal[] = [], all: Proposal[] = [];
  const walk = (nodes: Proposal[]) => {
    if (nodes.length) groups.push(nodes);
    for (const n of nodes) { all.push(n); if (n.children?.length) walk(n.children); else leaves.push(n); }
  };
  walk(list);
  const marked = leaves.filter((n) => n.level !== undefined && n.hours);
  if (all.length < CHECK_FROM || marked.length < leaves.length * 0.7) return [];
  const out: Flaw[] = [];

  // Hours that follow from the level alone, or levels that climb in nearly every group.
  const perLevel = new Map<number, Set<string>>();
  for (const n of marked) perLevel.set(n.level!, (perLevel.get(n.level!) ?? new Set()).add(n.hours!.join('-')));
  const tied = marked.length >= 30 && perLevel.size >= 3 && [...perLevel.values()].every((s) => s.size === 1);
  const rows = groups.map((g) => g.filter((n) => !n.children?.length).map((n) => n.level ?? 0)).filter((r) => r.length > 4);
  const climbing = rows.filter((r) => r.every((l, i) => !i || l >= r[i - 1]!) && r[0] !== r.at(-1)).length;
  if (tied || (rows.length >= 8 && climbing > rows.length * 0.75)) out.push({ kind: 'pattern' });

  const ordered = all.filter((n) => n.after?.length).length;
  if (ordered < all.length * 0.05) out.push({ kind: 'order', n: ordered, all: all.length });

  const need = leaves.filter((n) => n.tier === 'core').reduce(([a, b], n) => [a + (n.hours?.[0] ?? 0), b + (n.hours?.[1] ?? 0)] as [number, number], [0, 0] as [number, number]);
  if (hours && need[0] > hours) out.push({ kind: 'time', a: Math.round(need[0]), b: Math.round(need[1]), n: hours });

  const seen = new Map<string, { name: string; n: number }>();
  for (const n of leaves) { const name = plain(n.title), k = normalize(name), s = seen.get(k); if (s) s.n++; else seen.set(k, { name, n: 1 }); }
  const twice = [...seen.values()].filter((s) => s.n > 1);
  if (twice.length > 1) out.push({ kind: 'repeats', n: twice.length, names: twice.slice(0, 40).map((s) => s.name) });
  return out;
}
