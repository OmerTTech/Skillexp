import type { AiTask } from '../domain/ai-schema.ts';
import { schemas } from './schemas.ts';

export type Env = Record<string, string | undefined>;
export interface Provider {
  name: string;
  models: string[];
  /** Free tiers limit tokens per minute, so long course material is shortened per provider. */
  materialLimit: number;
  /** `plain` asks for JSON without a schema, for models that refuse one. */
  call(model: string, system: string, user: string, signal: AbortSignal, task: AiTask, plain?: boolean): Promise<string>;
}
export class ProviderError extends Error {
  readonly status: number;
  /** Seconds the provider asks us to wait, when it says so. */
  readonly wait: number | undefined;
  constructor(status: number, wait?: number) { super(`provider answered ${status}`); this.status = status; this.wait = wait; }
}

const GEMINI = 'gemini-helium,gemini-4-hydrogen,gemini-3.5-flash-lite,gemini-3.8-flash,gemini-3.6-flash';
const GROQ = 'openai/gpt-oss-120b,openai/gpt-oss-20b';
/**
 * Which model is asked first for which task, from real answers in Azerbaijani, Turkish and English (docs/AI-DENETIM.md). Maps need the most thought and the longest answers, which the free
 * Groq tier (8,000 tokens a minute) cannot give. A map is one request, so the strongest model is spent only there;
 * the small frequent tasks go to the light models.
 */
const ROUTES: Record<AiTask, string> = {
  map: 'gemini-helium,gemini-4-hydrogen,gemini-3.5-flash-lite,openai/gpt-oss-120b',
  expand: 'gemini-3.5-flash-lite,gemini-helium,openai/gpt-oss-120b,openai/gpt-oss-20b',
  study: 'gemini-3.5-flash-lite,openai/gpt-oss-120b,openai/gpt-oss-20b',
  translate: 'gemini-3.5-flash-lite,gemini-helium,openai/gpt-oss-120b',
  review: 'gemini-helium,gemini-3.5-flash-lite,openai/gpt-oss-120b',
  questions: 'gemini-3.5-flash-lite,gemini-helium,openai/gpt-oss-120b',
  judge: 'gemini-helium,gemini-3.5-flash-lite,openai/gpt-oss-120b',
  compare: 'gemini-helium,gemini-3.5-flash-lite,openai/gpt-oss-120b',
  hint: 'gemini-3.5-flash-lite,openai/gpt-oss-120b,openai/gpt-oss-20b',
};
/** How long a model may think. Opening one branch must feel quick; a whole map may take its time. */
const EFFORT: Record<AiTask, 'low' | 'medium'> = { map: 'medium', expand: 'low', study: 'low', review: 'medium', translate: 'low', questions: 'low', judge: 'medium', compare: 'medium', hint: 'low' };

const list = (v: string | undefined, fallback: string) => (v?.trim() || fallback).split(',').map((s) => s.trim()).filter(Boolean);
const key = (v: string | undefined) => v?.trim() || undefined;

async function post(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
  if (res.ok) return res.json();
  const text = (await res.text().catch(() => '')).slice(0, 20_000);
  const after = Number(res.headers.get('retry-after')), delay = Number(text.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)?.[1]);
  // A browser may not read Groq's retry-after header, but the message says the same: "try again in 1m7.6s".
  const said = text.match(/try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/), spoken = said ? Number(said[1] ?? 0) * 3600 + Number(said[2] ?? 0) * 60 + Number(said[3] ?? 0) : 0;
  // Google may report a wrong key as a bad request.
  throw new ProviderError(/API_KEY_INVALID/.test(text) ? 401 : res.status, after || delay || spoken || undefined);
}

function openAi(name: string, url: string, secret: string | undefined, models: string[], materialLimit: number): Provider {
  return {
    name, models, materialLimit,
    async call(model, system, user, signal, task, plain) {
      const oss = /^openai\/gpt-oss-/.test(model) && !plain;
      const data = (await post(`${url.replace(/\/$/, '')}/chat/completions`, secret ? { authorization: `Bearer ${secret}` } : {}, {
        model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        response_format: oss ? { type: 'json_schema', json_schema: { name: task, strict: true, schema: schemas[task] } } : { type: 'json_object' },
        // Without a limit of our own Groq cuts the answer at 3,072 tokens, in the middle of a map. Question and answer share 8,000 a minute.
        ...(oss ? { reasoning_effort: 'low', include_reasoning: false, max_completion_tokens: task === 'map' ? 5000 : 3000 } : {}),
      }, signal)) as { choices?: { message?: { content?: string } }[] };
      return data.choices?.[0]?.message?.content ?? '';
    },
  };
}

/** GEMINI_API_KEY and GEMINI_API_KEY_1 to _12, without repetitions. */
const geminiKeys = (env: Env) => ['', ...Array.from({ length: 12 }, (_, i) => `_${i + 1}`)]
  .flatMap((n) => { const value = key(env[`GEMINI_API_KEY${n}`]); return value ? [{ name: `GEMINI_API_KEY${n}`, value }] : []; })
  .filter((k, i, a) => a.findIndex((x) => x.value === k.value) === i);

export type Service = 'gemini' | 'groq';
/** Asks only for the list of models, which costs nothing and tells whether a key is accepted. */
export async function checkKey(service: Service, secret: string): Promise<'ok' | 'bad' | 'unreachable'> {
  if (!/^[\x21-\x7e]{20,200}$/.test(secret)) return 'bad';
  const [url, headers] = service === 'gemini' ? ['https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { 'x-goog-api-key': secret }] as const : ['https://api.groq.com/openai/v1/models', { authorization: `Bearer ${secret}` }] as const;
  // The address is the same for every key, so a stored answer could belong to another one.
  const res = await fetch(url, { headers, cache: 'no-store' }).catch(() => undefined);
  await res?.body?.cancel();
  if (!res || res.status >= 500) return 'unreachable';
  return res.ok || res.status === 429 ? 'ok' : 'bad';
}

/** The same for all keys in .env. Returns names, never keys. */
export const checkGeminiKeys = (env: Env) => Promise.all(geminiKeys(env).map(async (k) => {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': k.value }, signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
  await res?.body?.cancel();
  return { name: k.name, ok: !!res?.ok, status: res?.status ?? 0 };
}));

/** Providers with a key. Keys never leave this module. */
export function providers(env: Env): Provider[] {
  const out: Provider[] = [];
  const keys = geminiKeys(env), groq = key(env.GROQ_API_KEY), url = key(env.OPENAI_COMPAT_URL), model = key(env.OPENAI_COMPAT_MODEL);
  if (keys.length) out.push({
    name: 'Gemini', models: list(env.GEMINI_MODEL, GEMINI), materialLimit: 120_000,
    async call(id, system, user, signal, task, plain) {
      const send = (secret: string) => post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(id)}:generateContent`, { 'x-goog-api-key': secret }, {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', ...(plain ? {} : { responseJsonSchema: schemas[task], thinkingConfig: { thinkingLevel: EFFORT[task].toUpperCase() } }) },
      }, signal);
      // The next key replaces one that was deleted or mistyped. It is not used to get around a quota: Google counts
      // quotas per project and its terms forbid working around them, so a 429 moves on to another model instead.
      const use = async (): Promise<unknown> => {
        const current = keys[0]!;
        try { return await send(current.value); } catch (e) {
          if (!(e instanceof ProviderError) || e.status !== 401 || keys.length < 2) throw e;
          if (keys[0] === current) { keys.shift(); console.warn(`[ai] ${current.name} was not accepted`); }
          return use();
        }
      };
      const data = (await use()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
      return data.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text ?? '').join('') ?? '';
    },
  });
  // Groq counts question and answer against 8,000 tokens a minute, so a long file would leave no room for the map.
  if (groq) out.push(openAi('Groq', 'https://api.groq.com/openai/v1', groq, list(env.GROQ_MODEL, GROQ), 6_000));
  if (url && model) out.push(openAi('OpenAI compatible', url, key(env.OPENAI_COMPAT_KEY), list(model, ''), 24_000));
  return out;
}

export interface Step { provider: Provider; model: string }
/** The order for one task: its own list first, then every other configured model as a last resort. */
export function route(env: Env, all: Provider[], task: AiTask): Step[] {
  const steps = all.flatMap((provider) => provider.models.map((model) => ({ provider, model })));
  const first = list(env[`AI_${task.toUpperCase()}`], ROUTES[task]).flatMap((id) => steps.filter((s) => s.model === id));
  return [...new Set([...first, ...steps])];
}
