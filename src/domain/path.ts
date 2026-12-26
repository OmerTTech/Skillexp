import type { SkillMap, SkillNode } from './types.ts';
import { childrenOf } from './tree.ts';

export type StopKind = 'learn' | 'practice' | 'chest';
export interface Stop { id: string; kind: StopKind; nodeId: string }
export interface Section { nodeId: string; stops: Stop[] }

const TIER = { core: 0, recommended: 1, optional: 2 };

/** Prerequisites first, then lower levels, then what matters most. Stable for equal skills. */
export function learningOrder(nodes: SkillNode[]): SkillNode[] {
  const left = [...nodes].sort((a, b) => a.level - b.level || TIER[a.tier] - TIER[b.tier] || a.order - b.order);
  const ids = new Set(nodes.map((n) => n.id));
  const placed = new Set<string>();
  const out: SkillNode[] = [];
  while (left.length) {
    const i = left.findIndex((n) => n.prereqs.every((p) => !ids.has(p) || placed.has(p)));
    const [n] = left.splice(Math.max(0, i), 1);
    placed.add(n!.id);
    out.push(n!);
  }
  return out;
}

/**
 * Turns the skill in the centre into a walkable path. Each branch is a section and its own branches
 * are the stops, so a path stays short however large the map is: a stop with branches opens its own path.
 */
export function buildPath(map: SkillMap, centerId: string, opts: { practice: boolean; optional: boolean; level: number }): Section[] {
  const pick = (id: string) => learningOrder(childrenOf(map, id).filter((n) => n.level <= opts.level && (opts.optional || n.tier !== 'optional')));
  const learn = (n: SkillNode): Stop => ({ id: `l:${n.id}`, kind: 'learn', nodeId: n.id });
  const close = (nodeId: string, key: string, stops: Stop[]): Section => ({
    nodeId,
    stops: [
      ...stops,
      ...(opts.practice ? [{ id: `p:${key}`, kind: 'practice' as const, nodeId }] : []),
      { id: `c:${key}`, kind: 'chest', nodeId },
    ],
  });
  const kids = pick(centerId);
  if (!kids.length) {
    const self = map.nodes[centerId];
    return self ? [close(centerId, centerId, [learn(self)])] : [];
  }
  const sections: Section[] = [];
  let loose: SkillNode[] = [];
  const flush = () => {
    if (loose.length) sections.push(close(centerId, `${centerId}:${loose[0]!.id}`, loose.map(learn)));
    loose = [];
  };
  for (const kid of kids) {
    const stops = pick(kid.id);
    if (!stops.length) { loose.push(kid); if (loose.length === 6) flush(); continue; }
    flush();
    sections.push(close(kid.id, kid.id, stops.map(learn)));
  }
  flush();
  return sections;
}
