import { z } from 'zod';
import { create } from 'zustand';
import { cardOf, cardShape, readCard, type Card } from '../domain/profile.ts';
import { textShape } from '../domain/text-shape.ts';
import type { SkillMap } from '../domain/types.ts';
import { adopt, mapFile, readMap } from '../lib/share.ts';
import { useStore } from '../store/store.ts';
import { ACCOUNTS, afterSync, CloudError, rpc, useAccount } from './account.ts';

const label = z.string().max(60).nullish().transform((s) => s ?? '').catch('');
const page = z.object({
  me: z.object({ handle: z.string(), open: z.boolean() }).nullable(),
  people: z.array(z.object({ handle: z.string(), name: label, state: z.enum(['friend', 'asks', 'asked']), card: cardShape.nullish().catch(undefined), seen: z.string().nullish() })),
  gifts: z.array(z.object({ id: z.string(), mine: z.boolean(), handle: z.string(), name: label, title: textShape, skills: z.number(), taken: z.boolean(), at: z.string() })),
});
type Page = z.infer<typeof page>;
export type Person = Page['people'][number];
export type Gift = Page['gifts'][number];
interface Friends extends Page { state: 'idle' | 'ready' | 'failed' }
const NOBODY: Friends = { state: 'idle', me: null, people: [], gifts: [] };
export const useFriends = create<Friends>()(() => NOBODY);
/** How many things wait for an answer. */
export const useWaiting = () => useFriends((f) => f.people.filter((p) => p.state === 'asks').length + f.gifts.filter((g) => !g.mine).length);

let asked = 0;
export async function loadFriends(): Promise<void> {
  if (useAccount.getState().state !== 'in') return;
  // An older answer that arrives late must not hide what happened since, and nothing may arrive after signing out.
  const mine = ++asked;
  try { const p = page.parse(await rpc('friends_page')); if (mine === asked) useFriends.setState({ ...p, state: 'ready' }); }
  catch (e) { if (mine !== asked) return; console.warn('[friends]', (e as Error).message); if (useFriends.getState().state === 'idle') useFriends.setState({ state: 'failed' }); }
}

/** Runs after the friends are known and the own card is up to date. */
export const afterFriends = new Set<() => void>();
let shown = '';
/** Tells friends what is new. Sends nothing until a user name was chosen, and nothing twice. */
async function publish(handle: string, open: boolean): Promise<void> {
  const card = cardOf(useStore.getState()), now = JSON.stringify([handle, open, card]);
  if (now === shown) return;
  await rpc('save_profile', { p_handle: handle, p_card: card, p_open: open });
  shown = now;
}
export async function saveHandle(handle: string, open: boolean): Promise<void> {
  await publish(handle.trim().toLowerCase().replace(/^@/, ''), open);
  await loadFriends();
}
const refresh = async () => {
  await loadFriends();
  const { me } = useFriends.getState();
  if (me) await publish(me.handle, me.open).catch((e: Error) => console.warn('[friends]', e.message));
  if (me) afterFriends.forEach((f) => f());
};
export function startFriends() {
  if (!ACCOUNTS) return;
  afterSync.add(() => void refresh());
  useAccount.subscribe((a, before) => { if (a.state !== before.state && a.state === 'out') { shown = ''; asked++; useFriends.setState(NOBODY); } });
}

export const askFriend = async (handle: string) => { const r = await rpc('ask_friend', { p_handle: handle.trim().replace(/^@/, '') }); await loadFriends(); return r as 'friend' | 'asked'; };
export const answerFriend = async (handle: string, yes: boolean) => { await rpc('answer_friend', { p_handle: handle, p_yes: yes }); await loadFriends(); };
export const sendMap = async (handle: string, map: SkillMap) => {
  await rpc('send_map', { p_handle: handle, p_title: map.title, p_skills: Object.keys(map.nodes).length - 1, p_map: JSON.parse(mapFile(map)) as unknown });
  await loadFriends();
};
/** The copy gets an id that follows from the gift, so accepting twice after a lost connection gives one map. */
export async function takeGift(g: Gift): Promise<string> {
  const id = `g${g.id.replace(/-/g, '')}`;
  if (!useStore.getState().maps[id]) {
    const map = readMap(JSON.stringify(await rpc('open_gift', { p_id: g.id })));
    if (!map) throw new CloudError('failed');
    useStore.getState().addMap(adopt(map, id));
  }
  await rpc('close_gift', { p_id: g.id, p_taken: true });
  await loadFriends();
  return id;
}
export const refuseGift = async (g: Gift) => { await rpc('close_gift', { p_id: g.id, p_taken: false }); await loadFriends(); };
export async function seeProfile(handle: string): Promise<{ handle: string; card: Card } | undefined> {
  const r = await rpc('see_profile', { p_handle: handle }) as { handle?: string; card?: unknown } | null, card = readCard(r?.card);
  return r?.handle && card ? { handle: r.handle, card } : undefined;
}
const KNOWN = ['nobody', 'yourself', 'too_many', 'not_friends'] as const;
export const friendProblem = (e: unknown) => { const m = e instanceof CloudError ? e.message : ''; return `f_${KNOWN.find((k) => m === k) ?? 'failed'}` as const; };
