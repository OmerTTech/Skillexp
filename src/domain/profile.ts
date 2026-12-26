import { z } from 'zod';
import { BADGES, badges, totalXp } from './game.ts';
import { crownsOf, evaluate } from './progress.ts';
import { activeDays, dayKey, lastDays, streakOf } from './streak.ts';
import { textShape } from './text-shape.ts';
import type { ActivityEvent, MapProgress, SkillMap } from './types.ts';

export const LINKS = ['cv', 'linkedin', 'portfolio', 'github'] as const;
export type LinkKind = (typeof LINKS)[number];
/** What a person writes about themselves. It stays on the device until they choose a name for friends. */
export interface Profile { name: string; bio: string; links: Partial<Record<LinkKind, string>>; /** Maps that nobody else sees. */ hide: string[]; updatedAt: number }
export const NO_PROFILE: Profile = { name: '', bio: '', links: {}, hide: [], updatedAt: 0 };

/** Only web addresses: anything else could run code when somebody clicks it. */
export function webAddress(raw: string): string | undefined {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return undefined;
  const full = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w.-]+:\d/.test(text) ? text : `https://${text}`;
  if (!URL.canParse(full)) return undefined;
  const url = new URL(full);
  return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.') && !url.username && url.href.length <= 500 ? url.href : undefined;
}
const link = z.string().max(500).transform((s) => webAddress(s)).optional().catch(undefined);
export const profileShape = z.object({
  name: z.string().max(60), bio: z.string().max(400), links: z.object({ cv: link, linkedin: link, portfolio: link, github: link }),
  hide: z.array(z.string().max(60)).max(500), updatedAt: z.number(),
});

const day = z.string().regex(/^\d{4}-\d\d-\d\d$/), count = z.number().int().min(0).max(10_000_000).catch(0), pct = z.number().min(0).max(100);
/** What friends see. Comes from other people's devices, so every part is checked. No notes, no evidence, no goals. */
export const cardShape = z.object({
  v: z.literal(1), name: z.string().max(60).catch(''), bio: z.string().max(400).catch(''), links: z.object({ cv: link, linkedin: link, portfolio: link, github: link }).catch({}),
  xp: count, best: count, days: z.array(day).max(400).catch([]), done: count,
  badges: z.array(z.object({ id: z.enum(BADGES), tier: z.number().int().min(1).max(9) })).max(20).catch([]),
  maps: z.array(z.object({ title: textShape, pct, done: count, total: count })).max(100).catch([]),
  skills: z.array(z.object({ title: textShape, map: z.number().int().min(0).max(99), crowns: z.number().int().min(1).max(3) })).max(500).catch([]),
  recent: z.array(z.object({ title: textShape, day, kind: z.enum(['learn', 'complete', 'practice', 'review', 'evidence']) })).max(12).catch([]),
});
export type Card = z.infer<typeof cardShape>;
export const readCard = (raw: unknown): Card | undefined => { const r = cardShape.safeParse(raw); return r.success ? r.data : undefined; };

interface Has { maps: Record<string, SkillMap>; progress: Record<string, MapProgress>; events: ActivityEvent[]; chests: Record<string, number>; profile?: Profile | undefined }
const RECENT = new Set(['learn', 'complete', 'practice', 'review', 'evidence']);
/** `open`: leaves out what the person hides from others. */
export function cardOf(d: Has, open = true, now = Date.now()): Card {
  const profile = d.profile ?? NO_PROFILE, seen = Object.values(d.maps).filter((m) => !open || !profile.hide.includes(m.id)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100);
  const days = activeDays(d.events), window = new Set(lastDays(365, now)), undone = new Set(d.events.flatMap((e) => (e.undoes ? [e.undoes] : [])));
  const skills: Card['skills'] = [], maps: Card['maps'] = [];
  seen.forEach((m, i) => {
    const ev = evaluate(m, d.progress[m.id] ?? {}), own = Object.entries(d.progress[m.id] ?? {}).flatMap(([id, p]) => (m.nodes[id] && id !== m.rootId && crownsOf(p) ? [{ title: m.nodes[id].title, map: i, crowns: crownsOf(p) }] : []));
    maps.push({ title: m.title, pct: Math.min(100, Math.max(0, ev.nodes.get(m.rootId)!.pct)), done: own.length, total: Object.keys(m.nodes).length - 1 });
    skills.push(...own);
  });
  const recent: Card['recent'] = [], told = new Set<string>();
  for (const e of d.events.slice(-400).reverse()) {
    const node = d.maps[e.mapId]?.nodes[e.nodeId];
    if (recent.length === 8) break;
    if (!RECENT.has(e.kind) || e.undoes || undone.has(e.id) || e.xp < 0 || e.id.startsWith('fix-') || !node || told.has(node.id) || (open && profile.hide.includes(e.mapId))) continue;
    told.add(node.id);
    recent.push({ title: node.title, day: dayKey(e.at), kind: e.kind as Card['recent'][number]['kind'] });
  }
  return {
    v: 1, name: profile.name, bio: profile.bio, links: profile.links, xp: Math.max(0, totalXp(d.events)), best: streakOf(days, now).best, days: [...days].filter((x) => window.has(x)).sort(), done: skills.length,
    badges: badges(Object.values(d.maps), d.progress, d.events, Object.keys(d.chests).length, now).flatMap((b) => (b.tier ? [{ id: b.id, tier: b.tier }] : [])),
    maps, skills: skills.sort((a, b) => b.crowns - a.crowns).slice(0, 500), recent,
  };
}
