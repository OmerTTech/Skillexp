import type { Text } from '../domain/types.ts';
import type { Proposal } from '../domain/tree.ts';

/**
 * Compact outline used by the built-in maps. Two spaces are one level of depth.
 *   *0 English; Türkçe; Azərbaycanca | 2-4 < Sibling that comes first
 * `*` core, `+` recommended, `-` optional; the digit is the level. One title means it is the same everywhere.
 *   Several prerequisites are joined with ` + `.
 *   ! practice in English;; Türkçe;; Azərbaycanca
 */
const triple = (raw: string, sep: string): Text => {
  const [en = '', tr, az] = raw.split(sep).map((s) => s.trim());
  return tr === undefined ? en : { en, tr, az: az ?? tr };
};
const label = (t: Text) => (typeof t === 'string' ? t : t.en);

export function parseLibrary(source: string): Proposal[] {
  const root: Proposal = { title: '', children: [] };
  const stack: Proposal[] = [root];
  for (const raw of source.split('\n')) {
    if (!raw.trim()) continue;
    const depth = (raw.length - raw.trimStart().length) / 2;
    const line = raw.trim();
    if (line.startsWith('!')) {
      const task = triple(line.slice(1), ';;');
      const owner = stack[depth]!;
      (owner.practices ??= []).push({ title: owner.title, detail: task, criteria: [] });
      continue;
    }
    const m = line.match(/^([*+-])(\d) (.+?)(?: \| (\d+(?:\.5)?)-(\d+))?(?: < (.+))?$/);
    if (!m) throw new Error(`Bad library line: ${line}`);
    const node: Proposal = {
      title: triple(m[3]!, ';'), tier: m[1] === '*' ? 'core' : m[1] === '+' ? 'recommended' : 'optional', level: Number(m[2]),
      hours: m[4] ? [Number(m[4]), Number(m[5])] : [1, 2], after: m[6]?.split(' + ').map((s) => s.trim()) ?? [], children: [],
    };
    stack[depth]!.children!.push(node);
    stack[depth + 1] = node;
    stack.length = depth + 2;
  }
  // The HTML element lists are data of their own; see html-elements.ts.
  return root.children!;
}
export const findIn = (list: Proposal[], title: string): Proposal | undefined => {
  for (const p of list) {
    if (label(p.title) === title) return p;
    const hit = p.children && findIn(p.children, title);
    if (hit) return hit;
  }
  return undefined;
};
