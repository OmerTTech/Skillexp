import { fromBackup, toBackup } from '../store/backup.ts';
import { LEVEL_SETS, newId } from '../domain/tree.ts';
import type { SkillMap, SkillNode, Text } from '../domain/types.ts';

/** The road without the traveller: no goal, no dates, nothing about what its owner knows. */
export const bare = (map: SkillMap): SkillMap => {
  const { goal: _g, known: _k, weeklyHours: _w, due: _d, openLevel: _o, keep: _s, ...rest } = map;
  return rest;
};
/** A copy of its own: changing or deleting it does not touch the map it came from. */
export const adopt = (map: SkillMap, id = newId('m')): SkillMap => ({ ...bare(map), id, createdAt: Date.now(), updatedAt: Date.now(), version: 1 });
export const mapFile = (map: SkillMap): string => toBackup({ maps: { [map.id]: bare(map) }, progress: {}, events: [], chests: {} });
/** Reads a map somebody sent. It is checked like a backup: parents exist, nothing loops. */
export function readMap(raw: string): SkillMap | undefined {
  const maps = Object.values(fromBackup(raw)?.maps ?? {});
  return maps.length === 1 && Object.keys(maps[0]!.nodes).length <= 50_000 ? maps[0] : undefined;
}

const pack = async (bytes: Uint8Array, stream: { readable: ReadableStream; writable: WritableStream }, limit = Infinity) => {
  const writer = stream.writable.getWriter(), reader = (stream.readable as ReadableStream<Uint8Array>).getReader(), out: Uint8Array[] = [];
  void writer.write(bytes).catch(() => {}); void writer.close().catch(() => {});
  let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > limit) { await reader.cancel(); throw new Error('too large'); } out.push(value); }
  const all = new Uint8Array(size); let at = 0;
  for (const p of out) { all.set(p, at); at += p.length; }
  return all;
};
/** A very large map takes a tenth of the room this way. */
export const squeeze = async (value: unknown): Promise<string> => to64(await pack(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream('deflate-raw')));
export const unsqueeze = async (code: string): Promise<unknown> => JSON.parse(new TextDecoder().decode(await pack(from64(code), new DecompressionStream('deflate-raw'), 100_000_000)));
const to64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const TIERS = ['core', 'recommended', 'optional'] as const;
type Row = [parent: number, title: Text, tier: number, level: number, lo: number, hi: number, after: number[], leaf: 0 | 1, summary?: Text];
/** The whole map inside a link, so that it opens without an account. Beyond the first size the short descriptions are left out. */
export async function mapLink(map: SkillMap, base: string): Promise<string> {
  const order: SkillNode[] = [map.nodes[map.rootId]!], at = new Map([[map.rootId, 0]]);
  const byParent = new Map<string, SkillNode[]>();
  for (const n of Object.values(map.nodes)) if (n.parentId) byParent.set(n.parentId, [...(byParent.get(n.parentId) ?? []), n]);
  for (let i = 0; i < order.length; i++) for (const n of (byParent.get(order[i]!.id) ?? []).sort((a, b) => a.order - b.order)) { at.set(n.id, order.length); order.push(n); }
  const encode = async (full: boolean) => {
    const rows = order.map((n) => { const row: Row = [n.parentId ? at.get(n.parentId)! : -1, n.title, TIERS.indexOf(n.tier), n.level, n.hours[0], n.hours[1], n.prereqs.flatMap((p) => at.get(p) ?? []), n.leaf ? 1 : 0]; if (full && n.summary) row.push(n.summary); return row; });
    return to64(await pack(new TextEncoder().encode(JSON.stringify([1, map.title, map.lang, map.domain, map.levels, map.source, rows])), new CompressionStream('deflate-raw')));
  };
  const full = await encode(true);
  return `${base}#/share/${full.length > 6000 ? await encode(false) : full}`;
}
/** Links come from anybody. The rows are turned into a normal map and then checked like a file. */
export async function readLink(code: string): Promise<SkillMap | undefined> {
  try {
    const [v, title, lang, domain, levels, source, rows] = JSON.parse(new TextDecoder().decode(await pack(from64(code), new DecompressionStream('deflate-raw'), 30_000_000))) as [number, Text, SkillMap['lang'], SkillMap['domain'], Text[], SkillMap['source'], Row[]];
    if (v !== 1 || !Array.isArray(rows) || rows.length > 50_000) return undefined;
    const nodes: SkillMap['nodes'] = {};
    rows.forEach(([parent, name, tier, level, lo, hi, after, leaf, summary], i) => {
      nodes[`n${i}`] = { id: `n${i}`, parentId: i ? `n${parent}` : null, title: name, tier: TIERS[tier] ?? 'recommended', level, hours: [lo, hi], prereqs: after.map((a) => `n${a}`), order: i, source, ...(leaf ? { leaf: true } : {}), ...(summary ? { summary } : {}) };
    });
    const now = Date.now();
    return readMap(toBackup({ maps: { shared: { id: 'shared', title, lang, domain, levels: levels.length ? levels : LEVEL_SETS.general, rootId: 'n0', source, nodes, createdAt: now, updatedAt: now, version: 1 } }, progress: {}, events: [], chests: {} }));
  } catch { return undefined; }
}
