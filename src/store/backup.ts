import { z } from 'zod';
import { profileShape, type Profile } from '../domain/profile.ts';
import { langShape, mapLangShape, textShape } from '../domain/text-shape.ts';
import { createsCycle } from '../domain/tree.ts';
import type { ActivityEvent, MapProgress, SkillMap } from '../domain/types.ts';

const text = textShape;
const source = z.enum(['library', 'ai', 'document', 'user']);
const node = z.object({
  id: z.string().min(1).max(60), parentId: z.string().nullable(), title: text, summary: text.optional(), objectives: z.array(text).optional(),
  practices: z.array(z.object({ id: z.string(), title: text, detail: text, criteria: z.array(text) })).optional(),
  tier: z.enum(['core', 'recommended', 'optional']), level: z.number().int().min(0).max(9), hours: z.tuple([z.number(), z.number()]),
  prereqs: z.array(z.string()), order: z.number(), source, leaf: z.boolean().optional(),
});
const map = z.object({
  id: z.string().min(1).max(60), title: text, domain: z.enum(['web', 'code', 'language', 'music', 'art', 'general']), levels: z.array(text).min(1).max(10),
  rootId: z.string(), nodes: z.record(z.string(), node), source, lang: mapLangShape, langs: z.array(langShape).max(3).optional(), keep: z.array(langShape).max(3).optional(), goal: z.string().optional(), known: z.string().optional(),
  weeklyHours: z.number().optional(), due: z.iso.date().optional(), openLevel: z.number().optional(), createdAt: z.number(), updatedAt: z.number(), version: z.number(),
});
const attempts = z.object({
  best: z.object({ score: z.number().int().min(0).max(100), answer: z.string().max(12_000), at: z.number() }).optional(), last: z.object({ score: z.number().int().min(0).max(100), at: z.number() }).optional(), hint: z.array(z.string().max(80)).max(5).optional(),
});
const progress = z.object({
  tries: z.record(z.string().max(80), attempts).optional(),
  learned: z.number().min(0).max(100), startedAt: z.number().optional(), practicedAt: z.number().optional(), completedAt: z.number().optional(), known: z.boolean().optional(),
  reviews: z.number().min(0), reviewedAt: z.number().optional(), weakAt: z.number().optional(), time: z.record(z.iso.date(), z.number().min(0).max(1440)).optional(), selfLevel: z.number().optional(), note: z.string().optional(),
  evidence: z.array(z.object({ id: z.string(), kind: z.enum(['project', 'exam', 'certificate', 'link', 'experience']), text: z.string(), url: z.string().optional(), at: z.number() })),
});
const event = z.object({
  id: z.string(), at: z.number(), kind: z.enum(['complete', 'reopen', 'practice', 'review', 'learn', 'chest', 'create', 'expand', 'evidence']),
  mapId: z.string(), nodeId: z.string(), xp: z.number().min(-1000).max(1000), undoes: z.string().optional(),
});
const file = z.object({
  app: z.enum(['skillexp', 'atlarea']), format: z.literal(1), maps: z.record(z.string(), map), progress: z.record(z.string(), z.record(z.string(), progress)),
  events: z.array(event), chests: z.record(z.string(), z.number()), profile: profileShape.optional(),
});

export interface Data {
  maps: Record<string, SkillMap>;
  progress: Record<string, MapProgress>;
  events: ActivityEvent[];
  chests: Record<string, number>;
  profile?: Profile | undefined;
}
export const toBackup = ({ maps, progress, events, chests, profile }: Data): string =>
  JSON.stringify({ app: 'skillexp', format: 1, exportedAt: new Date().toISOString(), maps, progress, events, chests, ...(profile ? { profile } : {}) });

/** Returns undefined unless the file is a complete and consistent backup: every parent exists and no hierarchy loops. */
export function fromBackup(raw: string): Data | undefined {
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return undefined; }
  const parsed = file.safeParse(json);
  if (!parsed.success) return undefined;
  const data = parsed.data as unknown as Data;
  for (const [id, m] of Object.entries(data.maps)) {
    if (m.id !== id || m.nodes[m.rootId]?.parentId !== null) return undefined;
    const seen = new Map<string, boolean>([[m.rootId, true]]);
    const reaches = (nid: string, trail: Set<string>): boolean => {
      const known = seen.get(nid);
      if (known !== undefined) return known;
      const parent = m.nodes[nid]?.parentId;
      const ok = !!parent && !!m.nodes[parent] && !trail.has(parent) && reaches(parent, trail.add(parent));
      seen.set(nid, ok);
      return ok;
    };
    for (const [nid, n] of Object.entries(m.nodes)) {
      if (n.id !== nid || !reaches(nid, new Set([nid]))) return undefined;
      n.prereqs = n.prereqs.filter((p) => m.nodes[p] && p !== nid);
      n.level = Math.min(n.level, m.levels.length - 1);
    }
    for (const n of Object.values(m.nodes)) n.prereqs = n.prereqs.filter((p) => { const rest = n.prereqs; n.prereqs = rest.filter((x) => x !== p); const bad = createsCycle(m, n.id, p); n.prereqs = rest; return !bad; });
  }
  return data;
}
