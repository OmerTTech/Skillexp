import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApi } from './api.ts';
import type { Env } from '../src/ai/providers.ts';

const LIMIT = 700_000;

/** Bridges Node's request objects to the fetch-style handler, so the same handler can run on an edge platform. */
export function nodeApi(env: Env) {
  const handle = createApi(env);
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/')) return next();
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const c of req) {
        size += (c as Buffer).length;
        if (size > LIMIT) { res.writeHead(413, { 'content-type': 'application/json', connection: 'close' }).end('{"error":"too_large"}'); return; }
        chunks.push(c as Buffer);
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const out = await handle(new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, {
        method: req.method ?? 'GET', headers, ...(hasBody ? { body: Buffer.concat(chunks).toString('utf8') } : {}),
      }));
      res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
    } catch (e) {
      console.error('[api]', (e as Error).name);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end('{"error":"ai_failed"}');
    }
  };
}
