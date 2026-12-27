import type { StudyAnswer } from '../domain/ai-schema.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { evaluate, type MapEval } from '../domain/progress.ts';
import { inLang, writeIn } from '../domain/languages.ts';
import { ancestorsOf, childrenOf, tx } from '../domain/tree.ts';
import type { MapProgress, SkillMap, SkillNode, Text } from '../domain/types.ts';
import { useT } from '../i18n/index.ts';
import { ask, problemOf, useAi, type AiProblem } from '../lib/api.ts';
import { useStore } from '../store/store.ts';

const NONE: MapProgress = {};
export const useEval = (map: SkillMap): MapEval => {
  const progress = useStore((s) => s.progress[map.id]) ?? NONE;
  return useMemo(() => evaluate(map, progress), [map, progress]);
};
/** The map in the address, or the one used last. */
export function useMapFor(mapId?: string): SkillMap | undefined {
  return useStore((s) => s.maps[mapId ?? s.lastMapId ?? ''] ?? (mapId ? undefined : Object.values(s.maps)[0]));
}

/** AI help for one skill: real sub-skills, or goals and practice tasks. Results are saved in the map, so each is asked once. */
export function useAssist(map: SkillMap) {
  const providers = useAi();
  const { lang: shown } = useT(), lang = writeIn(map, shown), name = (x: Text | undefined) => tx(x, lang), put = (s: string) => inLang(map, lang, s);
  const [busy, setBusy] = useState<{ task: 'grow' | 'study'; id: string }>();
  const [problem, setProblem] = useState<AiProblem>();
  const run = async (task: 'grow' | 'study', node: SkillNode, work: () => Promise<void>) => {
    if (busy) return;
    setBusy({ task, id: node.id }); setProblem(undefined);
    try { await work(); } catch (e) { setProblem(problemOf(e)); } finally { setBusy(undefined); }
  };
  const path = (n: SkillNode) => [...ancestorsOf(map, n.id), n].map((x) => name(x.title)).slice(-40);
  /** Names from the other branches, nearest to the top first, so that the AI does not teach the same thing twice. */
  const elsewhere = (n: SkillNode) => { const near = new Set([n.id, n.parentId, ...ancestorsOf(map, n.id).map((x) => x.id)]); return Object.values(map.nodes).filter((x) => !near.has(x.id) && x.parentId !== n.id && x.parentId !== n.parentId).map((x) => [ancestorsOf(map, x.id).length, name(x.title)] as const).sort((a, b) => a[0] - b[0]).slice(0, 120).map((x) => x[1]); };
  /** Everything somebody has to know to divide this skill well. */
  const context = (n: SkillNode) => ({
    lang, map: name(map.title), goal: map.goal ?? '', path: path(n), node: name(n.title), level: n.level, levels: map.levels.map((l) => tx(l, lang)),
    siblings: n.parentId ? childrenOf(map, n.parentId).filter((s) => s.id !== n.id).map((s) => name(s.title)).slice(0, 60) : [], existing: childrenOf(map, n.id).map((s) => name(s.title)).slice(0, 60), elsewhere: elsewhere(n), deeper: !!n.leaf,
  });
  const learn = (n: SkillNode, r: StudyAnswer) => {
    const put = (x: string) => (n.source === 'library' ? { [lang]: x } : inLang(map, lang, x));
    useStore.getState().patchNode(map.id, n.id, { summary: put(r.summary), objectives: r.objectives.map(put), practices: [...(n.practices ?? []), ...r.practices.map((p, i) => ({ title: put(p.title), detail: put(p.detail), criteria: p.criteria.map(put), id: `${n.id}-ai${i}` }))] });
  };
  return {
    put, name, context, learn,
    on: !!providers?.length, providers: providers ?? [], checking: providers === undefined, busy, problem, clear: () => setProblem(undefined),
    grow: (n: SkillNode) => run('grow', n, async () => {
      const r = await ask('expand', context(n));
      const added = useStore.getState().grow(map.id, n.id, r.nodes.map((x) => ({ ...x, title: put(x.title), ...(x.summary ? { summary: put(x.summary) } : {}) })), 'ai');
      if (!added) useStore.getState().patchNode(map.id, n.id, { leaf: true });
    }),
    study: (n: SkillNode) => run('study', n, async () => {
      const r = await ask('study', { lang, path: path(n), node: name(n.title), level: tx(map.levels[n.level], lang), children: childrenOf(map, n.id).map((c) => name(c.title)).slice(0, 40) });
      learn(n, r);
    }),
  };
}
export type Assist = ReturnType<typeof useAssist>;

/** The keys of the buttons in the skill panel. The panel itself says what is possible for the selected skill; a key only presses its button. `open` brings the panel back when it was closed. */
export function usePanelKeys(open?: () => void) {
  const show = useRef(open);
  show.current = open;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]') || (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]'))) return;
      // On a keyboard with other letters, such as a Russian one, the place of the key counts.
      const typed = e.key.toLowerCase(), k = /^[a-z0-9]$/.test(typed) ? typed : e.code.replace(/^(Key|Digit|Numpad)/, '').toLowerCase();
      if (!/^[mpekorc1-4]$/.test(k)) return;
      const button = () => document.querySelector<HTMLButtonElement>(`[data-panel] [data-key="${k}"]:not(:disabled)`);
      if (!document.querySelector('[data-panel]') && show.current) flushSync(show.current);
      button()?.click();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
