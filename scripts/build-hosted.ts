import { writeFileSync } from 'node:fs';
import { build } from 'vite';
/** Builds the version for static hosting (no server; AI works with the visitor's own key) into dist-hosted, next to the normal build. */
process.env.VITE_HOSTED = '1';
const out = process.argv[2] ?? 'dist-hosted';
await build({ build: { outDir: out, emptyOutDir: true }, logLevel: 'warn' });
// GitHub Pages would otherwise run Jekyll over the files.
writeFileSync(`${out}/.nojekyll`, '');
// Netlify and Cloudflare Pages read this file. GitHub Pages ignores it, so the main policy stays inside the page.
writeFileSync(`${out}/_headers`, `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'; object-src 'none'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/sw.js
  Cache-Control: no-cache
`);
