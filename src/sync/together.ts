import { z } from 'zod';
import { create } from 'zustand';
import { rootKey, type Rival } from '../domain/tries.ts';
import type { SkillMap } from '../domain/types.ts';
import { mapFile, readMap } from '../lib/share.ts';
import { useStore } from '../store/store.ts';
import { ACCOUNTS, rpc, useAccount } from './account.ts';
import { afterFriends, useFriends } from './friends.ts';

/** A friend who learns the same map. */
export interface Mate { handle: string; name: string; finished: Set<string>; mapAt: number }
interface Together {
  /** missing: the database does not know these functions yet, so nothing about them is shown. */
  state: 'idle' | 'ready' | 'missing';
  roots: string[]; mates: Record<string, Mate[]>;
}
const NONE: Together = { state: 'idle', roots: [], mates: {} };
export const useTogether = create<Together>()(() => NONE);

const label = z.string().max(60).nullish().transform((s) => s ?? '').catch('');
const cloudShape = z.array(z.object({ root: z.string(), finished: z.array(z.string()), map_at: z.number(), bests: z.array(z.object({ node: z.string(), task: z.string(), score: z.number(), at: z.number() })) }));
const matesShape = z.array(z.object({ handle: z.string(), name: label, finished: z.array(z.string()), map_at: z.number() }));
const bestsShape = z.array(z.object({ handle: z.string(), name: label, task: z.string(), score: z.number(), answer: z.string(), at: z.number(), verdict: z.object({ wins: z.boolean(), reason: z.string() }).nullish().transform((v) => v ?? undefined) }));

const on = () => ACCOUNTS && useAccount.getState().state === 'in' && !!useFriends.getState().me;
/** An older copy of the same map must not hide what the newer one says. */
const copies = () => {
  const out = new Map<string, SkillMap>();
  for (const m of Object.values(useStore.getState().maps)) { const k = rootKey(m), old = out.get(k); if (!old || m.updatedAt > old.updatedAt) out.set(k, m); }
  return out;
};
const ROOM = 1_700_000, AT_ONCE = 60;

async function work(start?: SkillMap): Promise<void> {
  if (!on() || useTogether.getState().state === 'missing') return;
  let cloud: z.infer<typeof cloudShape>;
  try { cloud = cloudShape.parse(await rpc('my_together')); }
  catch (e) { if (/could not find the function/i.test((e as Error).message)) useTogether.setState({ state: 'missing' }); throw e; }
  const known = new Map(cloud.map((c) => [c.root, c])), first = start && rootKey(start);
  for (const [root, map] of copies()) {
    const c = known.get(root);
    if (!c && root !== first) continue;
    const progress = useStore.getState().progress[map.id] ?? {}, finished = Object.keys(map.nodes).filter((id) => progress[id]?.completedAt).sort();
    const sent = new Map(c?.bests.map((b) => [`${b.node} ${b.task}`, b]));
    const bests = Object.entries(progress).flatMap(([node, p]) => (map.nodes[node] ? Object.entries(p.tries ?? {}).flatMap(([task, a]) => {
      const old = sent.get(`${node} ${task}`);
      return a.best && (!old || a.best.score > old.score || (a.best.score === old.score && a.best.at < old.at)) ? [{ node, task, ...a.best }] : [];
    }) : []));
    const file = !c || map.updatedAt > c.map_at ? mapFile(map) : '', fits = !!file && new TextEncoder().encode(file).length < ROOM;
    const news = !c || c.finished.slice().sort().join() !== finished.join();
    for (let i = 0; i === 0 ? news || fits || bests.length > 0 : i < bests.length; i += AT_ONCE) {
      await rpc('share_together', { p_root: root, p_start: !c && i === 0, p_finished: i === 0 && news ? finished : null, p_map: i === 0 && fits ? JSON.parse(file) as unknown : null, p_map_at: map.updatedAt, p_bests: bests.slice(i, i + AT_ONCE) });
    }
    if (!c) known.set(root, { root, finished, map_at: map.updatedAt, bests: [] });
  }
  useTogether.setState({ state: 'ready', roots: [...known.keys()] });
}
let line: Promise<unknown> = Promise.resolve();
/** Sends what is new of every shared map, one run after the other. `start` begins to share one more. */
export function syncTogether(start?: SkillMap): Promise<void> { const next = line.catch(() => {}).then(() => work(start)); line = next; return next; }

export async function loadMates(map: SkillMap): Promise<void> {
  if (!on()) return;
  if (useTogether.getState().state === 'idle') await syncTogether();
  const root = rootKey(map);
  if (!useTogether.getState().roots.includes(root)) return;
  const mates = matesShape.parse(await rpc('together_with', { p_root: root })).map((m) => ({ handle: m.handle, name: m.name || `@${m.handle}`, finished: new Set(m.finished), mapAt: m.map_at }));
  useTogether.setState((s) => ({ mates: { ...s.mates, [root]: mates } }));
}
export async function learnTogether(map: SkillMap): Promise<void> { await syncTogether(map); await loadMates(map); }
export async function learnAlone(map: SkillMap): Promise<void> {
  const root = rootKey(map);
  await line.catch(() => {});
  await rpc('leave_together', { p_root: root });
  useTogether.setState((s) => ({ roots: s.roots.filter((r) => r !== root), mates: { ...s.mates, [root]: [] } }));
}
/** The map as a friend has it now, checked like every file that comes from outside. */
export async function mateMap(map: SkillMap, handle: string): Promise<SkillMap | undefined> {
  const raw = await rpc('together_map', { p_root: rootKey(map), p_handle: handle });
  return raw ? readMap(JSON.stringify(raw)) : undefined;
}
/** Best answers of friends to the tasks of one skill. */
export async function rivalsOf(map: SkillMap, node: string): Promise<(Rival & { task: string })[]> {
  if (!on() || !useTogether.getState().roots.includes(rootKey(map))) return [];
  return bestsShape.parse(await rpc('skill_bests', { p_root: rootKey(map), p_node: node })).map((b) => ({ ...b, name: b.name || `@${b.handle}` }));
}
/** The own best answer goes first: a verdict on an answer the cloud does not know yet would be refused. */
export const saveVerdict = async (map: SkillMap, node: string, task: string, r: Rival, mineAt: number, wins: boolean, reason: string) => {
  await syncTogether();
  await rpc('save_verdict', { p_root: rootKey(map), p_node: node, p_task: task, p_handle: r.handle, p_mine_at: mineAt, p_their_at: r.at, p_wins: wins, p_reason: reason.slice(0, 900) });
};

export function startTogether() {
  if (!ACCOUNTS) return;
  afterFriends.add(() => void syncTogether().catch((e: Error) => console.warn('[together]', e.message)));
  useAccount.subscribe((a, before) => { if (a.state !== before.state && a.state === 'out') useTogether.setState(NONE, true); });
}
