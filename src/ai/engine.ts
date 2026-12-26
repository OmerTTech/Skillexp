import { answers, requests, type AiTask } from '../domain/ai-schema.ts';
import { prompts } from './prompts.ts';
import { ProviderError, providers, route, type Env, type Provider, type Step } from './providers.ts';

/** One model may take a minute; the whole chain must not keep anyone waiting much longer. */
const TIMEOUT = 60_000, PAUSE = 400;
export interface Pace { perMinute: number; total: number; hurry: number }
const ALONE: Pace = { perMinute: 15, total: 110_000, hurry: 1 };
/** The public site answers many people at once, and its host stops every request after 60 seconds. */
export const SHARED: Pace = { perMinute: 60, total: 50_000, hurry: 0.65 };
/** Silence after which a second model is asked as well, then another every ten seconds. Measured: a map takes about 27 seconds, the rest one to five. */
const PATIENCE: Record<AiTask, number> = { map: 32_000, expand: 12_000, study: 12_000, review: 15_000, translate: 15_000 };

/** Remembers which models are out of quota or gone, so that nobody waits for an answer that cannot come. */
function rests() {
  const map = new Map<string, { until: number; why: number; times: number }>();
  const live = (id: string) => { const b = map.get(id); return b && b.until > Date.now() ? b : undefined; };
  return {
    blocked: (id: string) => !!live(id),
    why: (id: string) => live(id)?.why,
    clear: (id: string) => { map.delete(id); },
    /** Each refusal in a row doubles the wait, up to an hour: that is how a used up day looks from here. */
    block(id: string, why: number, seconds = 0) {
      const times = map.get(id)?.why === why ? map.get(id)!.times + 1 : 0;
      map.set(id, { until: Date.now() + Math.max(seconds, why === 429 ? Math.min(3600, (seconds ? 15 : 60) * 2 ** times) : 0) * 1000, why, times });
    },
  };
}

/** Models wrap JSON in prose or code fences now and then. */
export function extractJson(raw: string): unknown {
  const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return undefined; }
}

/** Works in a signal that also ends by itself. Safari before 17.4 cannot join two signals. */
function limited(over: AbortSignal, ms: number): AbortSignal {
  if ('any' in AbortSignal) return AbortSignal.any([over, AbortSignal.timeout(ms)]);
  const both = new AbortController(), timer = setTimeout(() => both.abort(new DOMException('', 'TimeoutError')), ms);
  over.addEventListener('abort', () => { clearTimeout(timer); both.abort(over.reason); }, { once: true });
  return both.signal;
}
const digest = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

export type EngineError = 'invalid_request' | 'slow_down' | 'ai_off' | 'ai_key' | 'ai_quota' | 'ai_failed';
export interface Answer { status: number; body: object }
const fail = (status: number, error: EngineError): Answer => ({ status, body: { error } });
const good = (body: object): Answer => ({ status: 200, body });

/** Chooses the model, falls back, checks the answer. The server and the published site (with the visitor's own key) both use it. */
export function createEngine(env: Env, make: (env: Env) => Provider[] = providers, { perMinute, total, hurry }: Pace = ALONE) {
  const list = make(env);
  const cache = new Map<string, object>();
  const rest = rests();
  for (const task of Object.keys(requests)) for (const id of (env[`AI_${task.toUpperCase()}`] ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
    const owner = /^gemini/.test(id) ? 'Gemini' : 'Groq';
    if (list.some((p) => p.name === owner) && !list.some((p) => p.models.includes(id))) console.warn(`[ai] AI_${task.toUpperCase()}: ${id} is not in any model list`);
  }
  let stamps: number[] = [];

  async function run(task: AiTask, body: unknown): Promise<Answer> {
    const parsed = requests[task].safeParse(body);
    if (!parsed.success) return fail(400, 'invalid_request');
    if (!list.length) return fail(503, 'ai_off');
    const key = await digest(task + JSON.stringify(parsed.data));
    const before = cache.get(key);
    if (before) return good(before);

    const now = Date.now();
    stamps = stamps.filter((t) => now - t < 60_000);
    if (stamps.length >= perMinute) return fail(429, 'slow_down');
    stamps.push(now);

    const until = now + total, reasons = new Set<number>(), over = new AbortController();
    const steps = route(env, list, task).filter(({ provider, model }) => {
      const why = rest.why(provider.name) ?? rest.why(`${provider.name}/${model}`);
      if (why !== undefined) reasons.add(why);
      return why === undefined;
    });
    let found: object | undefined;

    async function tryModel({ provider, model }: Step): Promise<void> {
      const id = `${provider.name}/${model}`;
      const material = 'material' in parsed.data! ? parsed.data.material.slice(0, provider.materialLimit) : '';
      const prompt = (prompts[task] as (r: unknown, m: string) => { system: string; user: string })(parsed.data, material);
      for (let attempt = 0, plain = false; attempt < 2; attempt++) {
        const left = until - Date.now();
        if (left < 2000 || found) return;
        try {
          const raw = await provider.call(model, prompt.system, prompt.user, limited(over.signal, Math.min(TIMEOUT, left)), task, plain);
          const answer = answers[task].safeParse(extractJson(raw));
          if (!answer.success) { console.warn(`[ai] ${id}: answer did not match the schema`); reasons.add(0); return; }
          rest.clear(id);
          found ??= { ...answer.data, provider: provider.name };
          return;
        } catch (e) {
          if (found) return;
          const status = e instanceof ProviderError ? e.status : 0;
          // Status only: request contents and keys do not belong in logs.
          console.warn(`[ai] ${id}: ${status || (e as Error).name}`);
          reasons.add(status);
          if (status === 400 && !plain) { plain = true; continue; }
          if (status >= 500 && attempt === 0) { await new Promise((r) => setTimeout(r, PAUSE + Math.random() * PAUSE)); continue; }
          if (status === 429) rest.block(id, status, (e as ProviderError).wait);
          else if (status === 401) rest.block(provider.name, status, 300);
          // A model this account may not use says nothing about the others.
          else if (status === 403) rest.block(id, status, 3600);
          else if (status === 404) rest.block(id, status, 86_400);
          else if (status >= 500) rest.block(id, status, 30);
          // A model that did not answer in time is most likely busy; the next request should not wait for it again.
          else if ((e as Error).name === 'TimeoutError') rest.block(id, status, 180);
          return;
        }
      }
    }

    // One model at a time. If one is silent for too long the next starts beside it, and the first good answer counts.
    const running = new Set<Promise<void>>();
    while (!found && Date.now() < until && (steps.length || running.size)) {
      const next = steps.shift();
      if (next && !rest.blocked(next.provider.name)) { const job: Promise<void> = tryModel(next).finally(() => running.delete(job)); running.add(job); }
      if (!running.size) continue;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const patience = new Promise<void>((r) => { timer = setTimeout(r, !steps.length ? total : running.size > 1 ? 10_000 : PATIENCE[task] * hurry); });
      const all = (async () => { while (!found && running.size) await Promise.race(running); })();
      await Promise.race([all, patience]);
      clearTimeout(timer);
    }
    over.abort();
    if (found) {
      cache.set(key, found);
      if (cache.size > 200) cache.delete(cache.keys().next().value!);
      return good(found);
    }
    if (reasons.has(429)) return fail(429, 'ai_quota');
    return [...reasons].every((r) => r === 401 || r === 403) ? fail(502, 'ai_key') : fail(502, 'ai_failed');
  }

  return { names: list.map((p) => p.name), run };
}
