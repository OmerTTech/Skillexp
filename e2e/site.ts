import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { createApi } from '../server/api.ts';
import { dailyGate } from '../server/gate.ts';
/** Serves a built site the way GitHub Pages does: plain files, no API, no security headers. With an AI set up it also answers like the function on Netlify. */
const [dir = 'dist-hosted', port = '4875'] = process.argv.slice(2);
const TYPES: Record<string, string> = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const ai = process.env.OPENAI_COMPAT_URL ? createApi(process.env, undefined, dailyGate(process.env)) : undefined;
createServer(async (req, res) => {
  const path = new URL(req.url!, 'http://x').pathname, file = `${dir}${path === '/' ? '/index.html' : path}`;
  if (ai && path.startsWith('/api/')) {
    let body = '';
    for await (const c of req) body += String(c);
    const out = await ai(new Request(`http://${req.headers.host}${req.url}`, { method: req.method!, headers: req.headers as Record<string, string>, ...(body ? { body } : {}) }));
    res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
    return;
  }
  if (path.includes('..') || !existsSync(file)) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', TYPES[file.split('.').pop()!] ?? 'application/octet-stream');
  res.end(readFileSync(file));
}).listen(Number(port), '127.0.0.1');
