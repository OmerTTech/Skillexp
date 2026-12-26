import { requests, type AiTask } from '../src/domain/ai-schema.ts';
import { createEngine, SHARED, type EngineError } from '../src/ai/engine.ts';
import type { Env, Provider } from '../src/ai/providers.ts';
import type { Gate, Refusal } from './gate.ts';

export type ApiError = EngineError | Refusal | 'not_found' | 'forbidden' | 'too_large';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (status: number, error: ApiError) => json(status, { error });
const MAX_BODY = 600_000;

/** With a gate this is the public site: any host name, but nobody gets past the gate without its permission. */
export function createApi(env: Env, make?: (env: Env) => Provider[], gate?: Gate) {
  const engine = createEngine(env, make, gate ? SHARED : undefined);

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    // Another website open in the same browser must not be able to spend the user's quota.
    const origin = req.headers.get('origin'), host = req.headers.get('host') ?? url.host;
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) return fail(403, 'forbidden');
    // While the app only serves this computer, a foreign host name means someone pointed their domain at it (DNS rebinding).
    if (!gate && !env.HOST && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return fail(403, 'forbidden');
    if (url.pathname === '/api/ai/status' && req.method === 'GET') return json(200, { providers: engine.names });
    const task = url.pathname.match(/^\/api\/ai\/(\w+)$/)?.[1];
    if (!task || !Object.hasOwn(requests, task) || req.method !== 'POST') return fail(404, 'not_found');
    if (!req.headers.get('content-type')?.includes('application/json')) return fail(400, 'invalid_request');
    const raw = await req.text();
    if (raw.length > MAX_BODY) return fail(413, 'too_large');
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return fail(400, 'invalid_request'); }
    const refused = await gate?.(req);
    if (refused) return fail(refused === 'sign_in' ? 401 : refused === 'day_used' ? 429 : 503, refused);
    const answer = await engine.run(task as AiTask, body);
    return json(answer.status, answer.body);
  };
}
