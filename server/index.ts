import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { nodeApi } from './node-adapter.ts';

const root = resolve(import.meta.dirname, '..');
// The browser tests set SKILLEXP_NO_ENV, so that they can never spend the quota of real keys.
if (!process.env.SKILLEXP_NO_ENV) try { process.loadEnvFile(join(root, '.env')); } catch { /* No .env: everything except AI works. */ }

const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/ is missing. Run "npm run build" first.');
  process.exit(1);
}
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.wasm': 'application/wasm',
};
/** The account service, when one is set up. The page may talk to nothing else. */
const accounts = URL.canParse(process.env.VITE_SUPABASE_URL ?? '') ? ` ${new URL(process.env.VITE_SUPABASE_URL!).origin}` : '';
const human = process.env.VITE_TURNSTILE_KEY ? "script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; " : '';
const CSP = `default-src 'self'; ${human}style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'${accounts}; frame-ancestors 'none'; base-uri 'none'`;
const api = nodeApi(process.env);
const port = Number(process.env.PORT) || 4870;
const host = process.env.HOST || '127.0.0.1';

createServer((req, res) => {
  void api(req, res, () => {
    let path: string;
    try { path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!)); } catch { res.writeHead(400).end(); return; }
    let file = join(dist, path);
    // A missing script must fail as missing; answering with the page would hide the reason.
    if (path.startsWith(`${sep}assets${sep}`) && !existsSync(file)) { res.writeHead(404).end(); return; }
    if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) file = join(dist, 'index.html');
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': path.startsWith(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
      'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    });
    createReadStream(file).pipe(res);
  });
}).listen(port, host, () => console.log(`Skillexp: http://localhost:${port}`));
