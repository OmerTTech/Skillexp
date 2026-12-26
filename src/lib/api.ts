import type { AiTask, ExpandAnswer, MapAnswer, ReviewAnswer, StudyAnswer, TranslateAnswer, requests } from '../domain/ai-schema.ts';
import type { z } from 'zod';
import { useEffect, useState } from 'react';
import { getKeys, useKeys } from './keys.ts';

type Answers = { map: MapAnswer; expand: ExpandAnswer; study: StudyAnswer; review: ReviewAnswer; translate: TranslateAnswer };
export type AiProblem = 'ai_off' | 'ai_key' | 'ai_quota' | 'ai_failed' | 'slow_down' | 'too_large' | 'offline' | 'key_here' | 'offline_here';
const PROBLEMS: AiProblem[] = ['ai_off', 'ai_key', 'ai_quota', 'ai_failed', 'slow_down', 'too_large'];
export class AiError extends Error {
  readonly problem: AiProblem;
  constructor(problem: AiProblem) { super(problem); this.problem = problem; }
}

/** The published version is plain files without a server. There the page itself asks the AI, with the visitor's own key. */
export const HOSTED = import.meta.env.VITE_HOSTED === '1';

/** Kept between questions, because it remembers answers and which models are out of quota. */
let engine: { of: string; made: Promise<ReturnType<typeof import('../ai/engine.ts').createEngine>> } | undefined;
async function askHere(task: AiTask, body: unknown): Promise<object> {
  const { gemini, groq } = getKeys(), of = `${gemini} ${groq}`;
  if (engine?.of !== of) engine = { of, made: import('../ai/engine.ts').then((m) => m.createEngine({ GEMINI_API_KEY: gemini, GROQ_API_KEY: groq })) };
  const current = engine;
  let answer: { status: number; body: object };
  try { answer = await (await current.made).run(task, body); } catch (e) { console.warn(e); engine = undefined; throw new AiError(navigator.onLine ? 'ai_failed' : 'offline_here'); }
  if (answer.status === 200) return answer.body;
  const problem = PROBLEMS.find((p) => p === (answer.body as { error?: string }).error) ?? 'ai_failed';
  throw new AiError(problem === 'ai_key' ? 'key_here' : problem === 'ai_failed' && !navigator.onLine ? 'offline_here' : problem);
}

export async function ask<T extends AiTask>(task: T, body: z.input<(typeof requests)[T]>): Promise<Answers[T]> {
  if (HOSTED) return (await askHere(task, body)) as Answers[T];
  let res: Response;
  try { res = await fetch(`./api/ai/${task}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new AiError('offline'); }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new AiError(PROBLEMS.find((p) => p === data.error) ?? 'ai_failed');
  return data as Answers[T];
}
export const problemOf = (e: unknown): AiProblem => (e instanceof AiError ? e.problem : 'ai_failed');

let known: Promise<string[]> | undefined;
export const aiProviders = () =>
  (known ??= fetch('./api/ai/status').then(async (r) => (r.ok ? ((await r.json()) as { providers: string[] }).providers : [])).catch(() => { known = undefined; return []; }));
/** undefined while checking, then the names of configured providers. */
export const useAi: () => string[] | undefined = HOSTED ? useAiHere : useAiServer;
function useAiHere(): string[] {
  const keys = useKeys();
  return [...(keys.gemini ? ['Gemini'] : []), ...(keys.groq ? ['Groq'] : [])];
}
function useAiServer(): string[] | undefined {
  const [list, set] = useState<string[]>();
  useEffect(() => { let on = true; void aiProviders().then((l) => on && set(l)); return () => { on = false; }; }, []);
  return list;
}
