import type { MapLang, Lang, SkillMap, SkillNode, Source, Text, Tier } from './types.ts';

export const tx = (text: Text | undefined, lang: MapLang): string =>
  text === undefined ? '' : typeof text === 'string' ? text : text[lang as Lang] || text.en || Object.values(text).find(Boolean) || '';

let counter = 0;
export const newId = (prefix = 'n'): string =>
  `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Comparable form of a title: case, accents and punctuation do not make a new skill. */
export const normalize = (title: string): string =>
  title
    .toLocaleLowerCase('en')
    .replace(/ı/g, 'i').replace(/ə/g, 'e')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/<\/?([\w-]+)>/g, 'tag $1')
    .replace(/c\+\+/g, 'cpp').replace(/c#/g, 'csharp')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const names = (t: Text): string[] => (typeof t === 'string' ? [t] : Object.values(t)).map((n) => normalize(n) || n.trim());

const indexCache = new WeakMap<object, Map<string, SkillNode[]>>();
/** Children by parent id, sorted. Cached per immutable `nodes` object. */
export function childIndex(map: SkillMap): Map<string, SkillNode[]> {
  let index = indexCache.get(map.nodes);
  if (!index) {
    index = new Map();
    for (const n of Object.values(map.nodes)) {
      if (n.parentId === null) continue;
      const list = index.get(n.parentId);
      if (list) list.push(n);
      else index.set(n.parentId, [n]);
    }
    for (const list of index.values()) list.sort((a, b) => a.order - b.order);
    indexCache.set(map.nodes, index);
  }
  return index;
}
export const childrenOf = (map: SkillMap, id: string): SkillNode[] => childIndex(map).get(id) ?? [];

/** Root first, the node's parent last. */
export function ancestorsOf(map: SkillMap, id: string): SkillNode[] {
  const out: SkillNode[] = [];
  const seen = new Set([id]);
  let node = map.nodes[id];
  while (node?.parentId && !seen.has(node.parentId)) {
    seen.add(node.parentId);
    node = map.nodes[node.parentId];
    if (node) out.unshift(node);
  }
  return out;
}

export function descendantsOf(map: SkillMap, id: string): SkillNode[] {
  const out: SkillNode[] = [];
  const stack = [...childrenOf(map, id)].reverse();
  while (stack.length) {
    const n = stack.pop()!;
    out.push(n);
    stack.push(...[...childrenOf(map, n.id)].reverse());
  }
  return out;
}

/** Would "node needs prereq" close a loop, directly or through the hierarchy? */
export function createsCycle(map: SkillMap, nodeId: string, prereqId: string): boolean {
  if (nodeId === prereqId) return true;
  if (ancestorsOf(map, nodeId).some((a) => a.id === prereqId)) return true;
  const seen = new Set<string>();
  const stack = [prereqId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === nodeId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    const n = map.nodes[id];
    if (!n) continue;
    stack.push(...n.prereqs, ...childrenOf(map, id).map((c) => c.id));
  }
  return false;
}

/** What an AI answer, a document or a library outline looks like before it becomes nodes. */
export interface Proposal {
  title: Text;
  summary?: Text;
  tier?: Tier;
  level?: number;
  hours?: [number, number];
  /** Titles of siblings that should come first. */
  after?: string[];
  objectives?: Text[];
  practices?: { title: Text; detail: Text; criteria: Text[] }[];
  leaf?: boolean;
  children?: Proposal[];
}
export interface GraftResult {
  map: SkillMap;
  added: string[];
  skipped: { title: string; reason: 'duplicate' | 'empty' | 'limit' }[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The only way new skills enter a map. Proposals are untrusted: ids are ours, duplicates of
 * siblings and ancestors are dropped, levels and hours are clamped, and prerequisites that
 * would close a loop are ignored. Existing nodes are never changed or removed.
 */
export function graft(map: SkillMap, parentId: string, proposals: Proposal[], source: Source): GraftResult {
  const parent = map.nodes[parentId];
  if (!parent) return { map, added: [], skipped: [] };
  const nodes = { ...map.nodes };
  const added: string[] = [];
  const skipped: GraftResult['skipped'] = [];
  let work: SkillMap = { ...map, nodes };

  const insert = (pid: string, list: Proposal[], taken: Set<string>, base: SkillNode[]) => {
    const siblings = new Map<string, string>();
    for (const s of base) for (const n of names(s.title)) siblings.set(n, s.id);
    let order = base.reduce((m, s) => Math.max(m, s.order), -1);
    const created: { id: string; p: Proposal }[] = [];
    for (const p of list) {
      const title = typeof p.title === 'string' ? p.title.trim().slice(0, 90) : p.title;
      const keys = names(title).filter(Boolean);
      const label = tx(title, map.lang);
      if (!keys.length) { skipped.push({ title: label, reason: 'empty' }); continue; }
      const twin = keys.map((k) => siblings.get(k)).find((id) => id && map.nodes[id]);
      // The skill is there already: it stays as it is, and what is new below it still gets its place.
      if (twin && p.children?.length) { insert(twin, p.children, new Set([...taken, ...names(map.nodes[twin]!.title)]), childrenOf(map, twin)); continue; }
      if (keys.some((k) => siblings.has(k) || taken.has(k))) { skipped.push({ title: label, reason: 'duplicate' }); continue; }
      const id = newId();
      const lo = clamp(Math.round((p.hours?.[0] ?? 1) * 2) / 2, 0.5, 400);
      const hi = clamp(Math.round((p.hours?.[1] ?? lo * 2) * 2) / 2, lo, 800);
      nodes[id] = {
        id, parentId: pid, title, tier: p.tier ?? 'core', source, prereqs: [], order: ++order,
        level: clamp(Math.round(p.level ?? nodes[pid]!.level), 0, map.levels.length - 1),
        hours: [lo, hi],
        ...(p.summary ? { summary: p.summary } : {}),
        ...(p.leaf ? { leaf: true } : {}),
        ...(p.objectives?.length ? { objectives: p.objectives } : {}),
        ...(p.practices?.length ? { practices: p.practices.map((x) => ({ ...x, id: newId('p') })) } : {}),
      };
      for (const k of keys) siblings.set(k, id);
      created.push({ id, p });
      added.push(id);
    }
    if (created.some(({ p }) => p.after?.length)) work = { ...map, nodes: { ...nodes } };
    for (const { id, p } of created) {
      for (const ref of p.after ?? []) {
        const target = siblings.get(normalize(ref) || ref.trim());
        if (!target || createsCycle(work, id, target)) continue;
        // Only the order changes here, not who belongs to whom, so the copy and its index of children stay valid.
        work.nodes[id] = nodes[id] = { ...nodes[id]!, prereqs: [...new Set([...nodes[id]!.prereqs, target])] };
      }
    }
    for (const { id, p } of created) {
      if (p.children?.length) insert(id, p.children, new Set([...taken, ...names(nodes[id]!.title)]), []);
    }
  };

  const taken = new Set([...ancestorsOf(map, parentId), parent].flatMap((n) => names(n.title)));
  insert(parentId, proposals, taken, childrenOf(map, parentId));
  if (!added.length) return { map, added, skipped };
  return { map: { ...map, nodes, version: map.version + 1, updatedAt: Date.now() }, added, skipped };
}

/** Removes a node with everything under it, and any prerequisite that pointed at it. */
export function prune(map: SkillMap, ids: string[]): SkillMap {
  const gone = new Set(ids.filter((id) => id !== map.rootId).flatMap((id) => [id, ...descendantsOf(map, id).map((n) => n.id)]));
  if (!gone.size) return map;
  const nodes: SkillMap['nodes'] = {};
  for (const n of Object.values(map.nodes)) {
    if (gone.has(n.id)) continue;
    nodes[n.id] = n.prereqs.some((p) => gone.has(p)) ? { ...n, prereqs: n.prereqs.filter((p) => !gone.has(p)) } : n;
  }
  return { ...map, nodes, version: map.version + 1, updatedAt: Date.now() };
}

export const LEVEL_SETS = {
  general: [
    { en: 'Basics', tr: 'Temel', az: 'Əsas' },
    { en: 'Intermediate', tr: 'Orta', az: 'Orta' },
    { en: 'Advanced', tr: 'İleri', az: 'İrəli' },
    { en: 'Expert', tr: 'Uzman', az: 'Ekspert' },
  ],
  cefr: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
} satisfies Record<string, Text[]>;

/** "A1, A2, B1" typed by hand. Falls back to the general set. */
export function parseLevels(input: string): Text[] {
  const list = [...new Set(input.split(/[,;\n>]+/).map((s) => s.trim().slice(0, 24)).filter(Boolean))].slice(0, 10);
  return list.length ? list : LEVEL_SETS.general;
}

export function createMap(input: {
  title: Text; levels: Text[]; lang: MapLang; source: Source; domain?: Domain_; goal?: string; known?: string; weeklyHours?: number; due?: string; langs?: Lang[]; keep?: Lang[];
}, proposals: Proposal[]): SkillMap {
  const now = Date.now();
  const rootId = newId();
  const { title, levels, lang, source, domain = 'general', goal, known, weeklyHours, due, langs, keep } = input;
  const map: SkillMap = {
    id: newId('m'), title, domain, levels: levels.length ? levels : LEVEL_SETS.general, rootId, lang, source,
    ...(goal ? { goal } : {}), ...(known ? { known } : {}), ...(weeklyHours ? { weeklyHours } : {}), ...(due ? { due } : {}), ...(langs?.length ? { langs } : {}), ...(keep?.length ? { keep } : {}),
    createdAt: now, updatedAt: now, version: 1,
    nodes: { [rootId]: { id: rootId, parentId: null, title, tier: 'core', level: 0, hours: [1, 1], prereqs: [], order: 0, source } },
  };
  return { ...graft(map, rootId, proposals, source).map, version: 1 };
}
type Domain_ = SkillMap['domain'];

/** The same name in other branches. That can be right, "Rhythm" in reading and in playing, so it is shown and not forbidden. */
export function sameTitle(map: SkillMap, id: string): SkillNode[] {
  const own = new Set(names(map.nodes[id]!.title));
  return Object.values(map.nodes).filter((n) => n.id !== id && n.id !== map.rootId && names(n.title).some((x) => own.has(x))).slice(0, 6);
}
