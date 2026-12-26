import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
/** Serves a built site the way GitHub Pages does: plain files, no API, no security headers. */
const [dir = 'dist-hosted', port = '4875'] = process.argv.slice(2);
const TYPES: Record<string, string> = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
createServer((req, res) => {
  const path = new URL(req.url!, 'http://x').pathname, file = `${dir}${path === '/' ? '/index.html' : path}`;
  if (path.includes('..') || !existsSync(file)) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', TYPES[file.split('.').pop()!] ?? 'application/octet-stream');
  res.end(readFileSync(file));
}).listen(Number(port), '127.0.0.1');
