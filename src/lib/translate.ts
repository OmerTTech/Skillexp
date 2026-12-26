import { create } from 'zustand';
import { missing } from '../domain/languages.ts';
import type { Lang } from '../domain/types.ts';
import { useStore } from '../store/store.ts';
import { AiError, ask, problemOf, type AiProblem } from './api.ts';
import { tx } from '../domain/tree.ts';

interface Job { mapId?: string; lang?: Lang; done: number; total: number; problem?: AiProblem | undefined }
/** One translation at a time. Every finished part is saved, so a stopped one goes on where it was. */
export const useTranslation = create<Job>()(() => ({ done: 0, total: 0 }));
/** Did not work in this visit. Only a person starts it again, otherwise it would use up the free quota. */
const stopped = new Set<string>();
const COUNT = 60, CHARS = 6000, WAIT = 15_000;

function parts(texts: string[]): string[][] {
  const out: string[][] = [];
  let size = 0;
  for (const s of texts) {
    if (!out.length || out.at(-1)!.length >= COUNT || size + s.length > CHARS) { out.push([]); size = 0; }
    out.at(-1)!.push(s); size += s.length;
  }
  return out;
}
export async function translateMap(mapId: string, lang: Lang): Promise<void> {
  const now = useTranslation.getState();
  if (now.mapId) return;
  const map = useStore.getState().maps[mapId];
  if (!map) return;
  const todo = missing(map, lang);
  stopped.delete(`${mapId}/${lang}`);
  useTranslation.setState({ mapId, lang, done: 0, total: todo.length, problem: undefined });
  try {
    for (const texts of parts(todo)) {
      let got: { n: number; text: string }[] | undefined;
      for (let tries = 0; !got; tries++) {
        try { got = (await ask('translate', { from: map.lang, to: lang, subject: tx(map.title, map.lang), texts })).texts; }
        catch (e) { if (problemOf(e) !== 'slow_down' || tries > 4) throw e; await new Promise((r) => setTimeout(r, WAIT)); }
      }
      const dict = new Map(got.flatMap(({ n, text }) => (texts[n - 1] ? [[texts[n - 1]!, text] as const] : [])));
      if (!dict.size) throw new AiError('ai_failed');
      if (!useStore.getState().maps[mapId]) return;
      useStore.getState().addTexts(mapId, lang, dict);
      useTranslation.setState((s) => ({ done: s.done + texts.length }));
    }
    // What a model left out waits for a person: asking again and again would not end by itself.
    if (missing(useStore.getState().maps[mapId]!, lang).length) stopped.add(`${mapId}/${lang}`);
  } catch (e) { stopped.add(`${mapId}/${lang}`); useTranslation.setState({ problem: problemOf(e) }); }
  finally { useTranslation.setState({ mapId: undefined, lang: undefined } as unknown as Partial<Job>); }
}
/** Brings the map up to date in the languages its owner chose. */
export async function fillLanguages(mapId: string): Promise<void> {
  for (;;) {
    const map = useStore.getState().maps[mapId];
    const lang = map?.langs?.find((l) => !stopped.has(`${mapId}/${l}`) && missing(map, l).length);
    if (!lang || useTranslation.getState().mapId) return;
    await translateMap(mapId, lang);
  }
}
