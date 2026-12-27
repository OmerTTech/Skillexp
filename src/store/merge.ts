import { XP } from '../domain/game.ts';
import { createsCycle } from '../domain/tree.ts';
import { mergeTries } from '../domain/tries.ts';
import type { ActivityEvent, MapProgress, NodeProgress, SkillMap } from '../domain/types.ts';
import type { Data } from './backup.ts';

const later = (a?: number, b?: number) => (a && b ? Math.max(a, b) : a ?? b);
const earlier = (a?: number, b?: number) => (a && b ? Math.min(a, b) : a ?? b);
/** Both devices may already hold the same minutes, so a day is not added up. */
const longest = (a?: Record<string, number>, b?: Record<string, number>) => (a && b ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((d) => [d, Math.max(a[d] ?? 0, b[d] ?? 0)])) : a ?? b);

/** The own map with what a friend added to theirs: new skills, and goals or tasks where the own skill has none. */
export function borrow(mine: SkillMap, theirs: SkillMap): { map: SkillMap; added: number } {
  const map = mergeMap({ ...mine, updatedAt: Infinity }, theirs), before = Object.keys(mine.nodes).length;
  let added = Object.keys(map.nodes).length - before;
  for (const [id, n] of Object.entries(theirs.nodes)) {
    const own = mine.nodes[id];
    if (!own || own.practices?.length || !n.practices?.length) continue;
    map.nodes[id] = { ...own, practices: n.practices, ...(own.objectives?.length || !n.objectives ? {} : { objectives: n.objectives }), ...(own.summary || !n.summary ? {} : { summary: n.summary }) };
    added++;
  }
  return { map: { ...map, updatedAt: mine.updatedAt }, added };
}

/** Nothing learned on either device is lost: the further one wins, and different notes are both kept. */
function mergeNode(a: NodeProgress, b: NodeProgress): NodeProgress {
  const notes = [a.note?.trim(), b.note?.trim()].filter((n): n is string => !!n);
  const note = notes.length < 2 ? notes[0] : notes[0]!.includes(notes[1]!) ? notes[0] : notes[1]!.includes(notes[0]!) ? notes[1] : notes.join('\n\n');
  const ids = new Set(a.evidence.map((e) => e.id));
  const completedAt = earlier(a.completedAt, b.completedAt);
  // "I already know this" only stands if nobody actually worked through it.
  const known = !!completedAt && (!a.completedAt || !!a.known) && (!b.completedAt || !!b.known);
  const all = {
    learned: Math.max(a.learned, b.learned), reviews: Math.max(a.reviews, b.reviews), evidence: [...a.evidence, ...b.evidence.filter((e) => !ids.has(e.id))],
    startedAt: earlier(a.startedAt, b.startedAt), practicedAt: later(a.practicedAt, b.practicedAt), completedAt, reviewedAt: later(a.reviewedAt, b.reviewedAt), weakAt: later(a.weakAt, b.weakAt), time: longest(a.time, b.time), tries: mergeTries(a.tries, b.tries),
    selfLevel: a.selfLevel || b.selfLevel, note, known: known || undefined,
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as unknown as NodeProgress;
}

/** The newer version of a map leads; skills that exist only in the other one are added to it. */
export function mergeMap(a: SkillMap, b: SkillMap): SkillMap {
  const [main, other] = b.updatedAt > a.updatedAt ? [b, a] : [a, b];
  if (main.rootId !== other.rootId) return main;
  const out: SkillMap = { ...main, nodes: { ...main.nodes } };
  const added: string[] = [];
  const add = (id: string) => {
    const n = other.nodes[id];
    if (!n || out.nodes[id] || !n.parentId) return;
    add(n.parentId);
    if (!out.nodes[n.parentId]) return;
    out.nodes[id] = { ...n, prereqs: [], level: Math.min(n.level, out.levels.length - 1) };
    added.push(id);
  };
  Object.keys(other.nodes).forEach(add);
  for (const id of added) for (const p of other.nodes[id]!.prereqs) {
    if (out.nodes[p] && !createsCycle(out, id, p)) out.nodes[id] = { ...out.nodes[id]!, prereqs: [...out.nodes[id]!.prereqs, p] };
  }
  return out;
}

export function mergeProgress(a: MapProgress, b: MapProgress): MapProgress {
  const out = { ...a };
  for (const [id, p] of Object.entries(b)) out[id] = out[id] ? mergeNode(out[id], p) : p;
  return out;
}

export function unionEvents(a: ActivityEvent[], b: ActivityEvent[]): ActivityEvent[] {
  const ids = new Set(a.map((e) => e.id));
  return [...a, ...b.filter((e) => !ids.has(e.id))].sort((x, y) => x.at - y.at);
}

/** What pays once per skill, however many devices it was done on. */
const ONCE: Partial<Record<ActivityEvent['kind'], string>> = { complete: 'complete', reopen: 'complete', practice: 'practice', evidence: 'evidence', chest: 'chest' };
export const isCorrection = (e: ActivityEvent) => e.id.startsWith('fix-');

/**
 * Both histories are kept in full. Where together they pay too much or too little, one more event corrects the sum.
 * Its id follows from the events it corrects, so two devices that merge each other's backup arrive at the same history.
 */
function mergeEvents(a: ActivityEvent[], b: ActivityEvent[], chests: Record<string, number>, sync: boolean): ActivityEvent[] {
  const all = unionEvents(a, b);
  const key = (e: ActivityEvent) => `${ONCE[e.kind]}|${e.mapId}|${e.nodeId}`;
  const net = (list: ActivityEvent[]) => {
    const sums = new Map<string, number>();
    for (const e of list) if (ONCE[e.kind]) sums.set(key(e), (sums.get(key(e)) ?? 0) + e.xp);
    return sums;
  };
  // Between synchronised devices everything both know is settled, and only what each did since then can count twice.
  const inA = new Set(a.map((e) => e.id)), inB = new Set(b.map((e) => e.id));
  const newA = sync ? net(a.filter((e) => !inB.has(e.id))) : undefined, newB = sync ? net(b.filter((e) => !inA.has(e.id))) : undefined;
  const settled = (k: string, sum: number) => { const x = newA!.get(k) ?? 0, y = newB!.get(k) ?? 0; return x * y > 0 ? sum - (Math.abs(x) < Math.abs(y) ? x : y) : sum; };
  const mine = net(a), theirs = net(b), both = net(all), last = new Map<string, ActivityEvent>();
  for (const e of all) if (ONCE[e.kind]) { const l = last.get(key(e)); if (!l || e.at > l.at || (e.at === l.at && e.id > l.id)) last.set(key(e), e); }
  const fixes: ActivityEvent[] = [];
  for (const [k, sum] of both) {
    const e = last.get(k)!;
    // Several chests can belong to one skill, and each of them pays.
    const opened = ONCE[e.kind] === 'chest' ? Object.keys(chests).filter((c) => { const own = `${e.mapId}/c:${e.nodeId}`; return c === own || c.startsWith(`${own}:`); }).length : 0;
    const due = opened ? opened * XP.chest : sync ? settled(k, sum) : Math.max(mine.get(k) ?? 0, theirs.get(k) ?? 0);
    if (due !== sum) fixes.push({ ...e, id: `fix-${e.id}`, at: e.at + 1, xp: due - sum, kind: ONCE[e.kind] === 'complete' ? (due < sum ? 'reopen' : 'complete') : e.kind });
  }
  return fixes.length ? unionEvents(all, fixes) : all;
}

/** `sync`: both sides already knew each other, so `theirs` holds only what changed on both. */
export function merge(mine: Data, theirs: Data, sync = false): Data {
  const maps = { ...mine.maps }, progress = { ...mine.progress };
  for (const [id, m] of Object.entries(theirs.maps)) maps[id] = maps[id] ? mergeMap(maps[id], m) : m;
  for (const [id, p] of Object.entries(theirs.progress)) progress[id] = progress[id] ? mergeProgress(progress[id], p) : p;
  const chests = { ...theirs.chests, ...mine.chests };
  const profile = (theirs.profile?.updatedAt ?? 0) > (mine.profile?.updatedAt ?? 0) ? theirs.profile : mine.profile;
  return { maps, progress, events: mergeEvents(mine.events, theirs.events, chests, sync), chests, ...(profile ? { profile } : {}) };
}
