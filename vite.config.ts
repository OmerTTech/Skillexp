import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { nodeApi } from './server/node-adapter.ts';

/** Serves the same API handler in development that `npm start` serves in production. */
const api = (env: Record<string, string>): Plugin => ({
  name: 'skillexp-api',
  configureServer(server) {
    server.middlewares.use(nodeApi(env));
  },
});

/** Tells the offline worker which files belong to this build, so that pages never opened before also work without a connection. */
const offline = (): Plugin => ({
  name: 'skillexp-offline',
  apply: 'build',
  writeBundle({ dir }, bundle) {
    const files = [...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `./${f}`), './icon.svg', './logo.svg', './icon-192.png', './icon-512.png', './icon-maskable.png', './apple-touch-icon.png', './manifest.webmanifest'];
    const path = join(dir!, 'sw.js'), id = createHash('sha256').update(files.join() + readFileSync(join(dir!, 'index.html'), 'utf8')).digest('hex').slice(0, 12);
    const source = readFileSync(path, 'utf8'), out = source.replace('[/* filled in by the build */]', JSON.stringify(files)).replace('skillexp-dev', `skillexp-${id}`);
    if (out === source) throw new Error('sw.js has no place for the file list');
    writeFileSync(path, out);
  },
});

/** Static hosts such as GitHub Pages send no security headers, so the policy travels inside the page. */
const policy = (accounts: string, human: boolean): Plugin => ({
  name: 'skillexp-policy',
  apply: 'build',
  transformIndexHtml: () => process.env.VITE_HOSTED !== '1' ? [] : [{
    tag: 'meta', injectTo: 'head-prepend',
    attrs: { 'http-equiv': 'content-security-policy', content: `default-src 'self'; ${human ? "script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; " : ''}style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' https://generativelanguage.googleapis.com https://api.groq.com${accounts}; base-uri 'none'` },
  }],
});

/** Everything named VITE_ ends up in the public files, so a secret key there must stop the build. */
function accountService(env: Record<string, string>): string {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key } = env;
  if (!url || !key) return '';
  const role = key.startsWith('eyJ') ? (JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString() || '{}') as { role?: string }).role : undefined;
  if (key.startsWith('sb_secret_') || (role && role !== 'anon')) throw new Error('VITE_SUPABASE_KEY is a secret key. Use the publishable key: this one would be visible to every visitor.');
  return ` ${new URL(url).origin}`;
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), api(loadEnv(mode, process.cwd(), '')), offline(), policy(accountService(loadEnv(mode, process.cwd(), 'VITE_')), !!loadEnv(mode, process.cwd(), 'VITE_').VITE_TURNSTILE_KEY)],
  server: { host: '127.0.0.1', port: 5173 },
  // Relative addresses, so the same build works at the root of a site and in a folder of one.
  base: './',
  build: { chunkSizeWarningLimit: 700 },
}));
