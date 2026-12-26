import type { Env } from '../src/ai/providers.ts';

export type Refusal = 'sign_in' | 'day_used' | 'ai_failed';
export type Gate = (req: Request) => Promise<Refusal | undefined>;

/** On the public site the owner's keys answer everybody, so only people with an account may ask, and only so often a day. The database checks both in one step. */
export const dailyGate = (env: Env): Gate => async (req) => {
  const authorization = req.headers.get('authorization') ?? '', { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: apikey } = env;
  if (!url || !apikey) return 'ai_failed';
  if (!/^Bearer \S+$/.test(authorization)) return 'sign_in';
  try {
    const res = await fetch(`${new URL(url).origin}/rest/v1/rpc/ai_take`, { method: 'POST', headers: { apikey, authorization, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(6000) });
    if (res.status === 401 || res.status === 403) return 'sign_in';
    // Any other trouble keeps the door closed: an open one would spend the keys without a limit.
    if (!res.ok) { console.warn(`[gate] ai_take: ${res.status}`); return 'ai_failed'; }
    return (await res.json()) === true ? undefined : 'day_used';
  } catch (e) { console.warn(`[gate] ${(e as Error).name}`); return 'ai_failed'; }
};
