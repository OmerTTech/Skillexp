import { tx } from './tree.ts';
import type { Lang, MapLang, SkillMap, SkillNode, Source, Text } from './types.ts';

export const ALL_LANGS: Lang[] = ['az', 'en', 'tr'];
export const isSiteLang = (l: MapLang): l is Lang => (ALL_LANGS as string[]).includes(l);

/** Changes every text of a map. Titles come first, so that a translation that stops halfway already helps. */
function each(map: SkillMap, change: (t: Text) => Text): SkillMap {
  // A plain text in ready-made content (HTML, A1) is the same word in every language.
  const by = (source: Source) => (source === 'library' ? (t: Text) => (typeof t === 'string' ? t : change(t)) : change), own = by(map.source);
  const title = own(map.title), levels = map.levels.map(own), nodes: Record<string, SkillNode> = {};
  for (const n of Object.values(map.nodes)) nodes[n.id] = { ...n, title: by(n.source)(n.title) };
  for (const n of Object.values(nodes)) {
    const f = by(n.source);
    if (n.summary) n.summary = f(n.summary);
    if (n.objectives) n.objectives = n.objectives.map(f);
    if (n.practices) n.practices = n.practices.map((p) => ({ ...p, title: f(p.title), detail: f(p.detail), criteria: p.criteria.map(f) }));
  }
  return { ...map, title, levels, nodes };
}
/** A plain text is in the language of the map. */
const lacks = (t: Text, map: SkillMap, lang: Lang) => (typeof t === 'string' ? lang !== map.lang : !t[lang]);

/** The texts, in the language of the map, that do not exist in this language yet. */
export function missing(map: SkillMap, lang: Lang): string[] {
  const out = new Set<string>();
  each(map, (t) => { const s = tx(t, map.lang); if (s && lacks(t, map, lang)) out.add(s); return t; });
  return [...out];
}
/** The map with these translations added. Nothing that is already there changes. */
export const withTexts = (map: SkillMap, lang: Lang, dict: ReadonlyMap<string, string>): SkillMap => each(map, (t) => {
  const s = tx(t, map.lang), other = lacks(t, map, lang) ? dict.get(s) : undefined;
  return other ? { ...(typeof t === 'string' ? { [map.lang]: t } : t), [lang]: other } : t;
});
/** The language new skills are written in: the one on screen if this map has it, otherwise its own. */
export const writeIn = (map: SkillMap, lang: Lang): MapLang => (lang === map.lang || map.source === 'library' || map.langs?.includes(lang) || typeof map.title !== 'string' && map.title[lang] ? lang : map.lang);
/** Marks a text as being in another language than the map. */
export const inLang = (map: SkillMap, lang: MapLang, text: string): Text => (lang === map.lang ? text : { [lang]: text });
