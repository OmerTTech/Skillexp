import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
/**
 * Takes the pictures of the README again, in all three languages: `node scripts/readme-images.ts`.
 * Two made-up people learn on a stand-in account service, so no real account or data is involved. Needs `dist-login`, which `npm run e2e` builds.
 */
const site = 'http://localhost:4877', DAY = 86_400_000;
const kids = [spawn(process.execPath, ['e2e/site.ts', 'dist-login', '4877'], { stdio: 'ignore' }), spawn(process.execPath, ['e2e/fake-supabase.ts'], { stdio: 'ignore' })];
const browser = await chromium.launch();

/** Puts learned skills on the map as if they were learned over the last days. */
const seed = (p: Page, how: { done: number; days: number[]; profile: object }) => p.evaluate(async ({ how, DAY }) => {
  const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('atlarea', 1); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const ask = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const kv = (mode: IDBTransactionMode) => db.transaction('kv', mode).objectStore('kv');
  const id = (await ask(kv('readonly').getAllKeys())).map(String).find((k) => k.startsWith('map:'))!.slice(4);
  const map = await ask(kv('readonly').get(`map:${id}`)) as { rootId: string; nodes: Record<string, { id: string; parentId: string | null; level: number }> };
  if (how.done) {
    const basics = Object.values(map.nodes).filter((n) => n.parentId && n.parentId !== map.rootId && !n.level), leaves = basics.slice(0, Math.round(basics.length * how.done));
    const progress: Record<string, object> = {}, events: object[] = [];
    leaves.forEach((n, i) => {
      const at = Date.now() - how.days[Math.floor((i / leaves.length) * how.days.length)]! * DAY - 60_000 * (leaves.length - i);
      progress[n.id] = { learned: 0, startedAt: at, completedAt: at, reviews: i % 3 ? 0 : 1, evidence: [], reviewedAt: Date.now(), ...(i % 2 ? {} : { practicedAt: at }) };
      events.push({ id: `demo-${i}`, at, kind: 'complete', mapId: id, nodeId: n.id, xp: 20 });
    });
    await ask(kv('readwrite').put(progress, `progress:${id}`)); await ask(kv('readwrite').put(events, 'events'));
  }
  await ask(kv('readwrite').put(how.profile, 'profile'));
  db.close();
}, { how, DAY });
const language = async (p: Page, lang: string) => { const m = p.locator('[data-testid=language]:visible').first(); await m.waitFor(); if (!(await p.locator('[data-first-visit]').isVisible())) await m.click(); await p.locator(`[data-lang=${lang}]:visible`).click(); };
const person = async (name: string, start: string, done: number, days: number[]) => {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })).newPage();
  p.setDefaultTimeout(20_000);
  await p.goto(`${site}/`); await language(p, 'en');
  await p.getByRole('button', { name: start, exact: true }).click(); await p.locator('[data-id]').first().waitFor(); await p.waitForTimeout(500);
  await seed(p, { done, days, profile: { name, bio: '', links: {}, hide: [] } }); await p.reload();
  await p.goto(`${site}/#/settings`); await p.getByRole('button', { name: 'Sign in with Google' }).click();
  await p.getByLabel('Name').fill(name.toLowerCase()); await p.getByRole('button', { name: 'Continue' }).click(); await p.getByText('Everything is saved in your account').waitFor();
  await p.goto(`${site}/#/friends`); await p.getByLabel('User name').fill(name.toLowerCase()); await p.getByRole('button', { name: 'Save' }).click(); await p.getByText(`@${name.toLowerCase()}`).waitFor();
  return p;
};
try {
  for (let i = 0; i < 80; i++) { try { await fetch('http://127.0.0.1:4876/auth/v1/settings'); await fetch(site); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const murad = await person('Murad', 'Drawing', 0.6, [6, 4, 3, 2, 1, 0]), leyla = await person('Leyla', 'Frontend development', 0.88, [8, 7, 5, 4, 3, 2, 1, 0]);
  await leyla.getByLabel('Your friend’s user name').fill('murad'); await leyla.getByRole('button', { name: 'Send a request' }).click(); await leyla.waitForTimeout(800);
  await murad.reload(); await murad.getByRole('button', { name: 'Accept' }).click(); await murad.waitForTimeout(800);
  const BIO = { en: 'Learning frontend, one small step a day.', az: 'Hər gün kiçik bir addımla frontend öyrənirəm.', tr: 'Her gün küçük bir adımla frontend öğreniyorum.' };
  for (const lang of ['en', 'az', 'tr'] as const) {
    mkdirSync(`docs/images/${lang}`, { recursive: true });
    await leyla.setViewportSize({ width: 1280, height: 800 });
    await language(leyla, lang);
    await seed(leyla, { done: 0, days: [], profile: { name: 'Leyla', bio: BIO[lang], links: { cv: 'https://example.com/cv', linkedin: 'https://example.com/in', portfolio: 'https://example.com' }, hide: [] } });
    await leyla.reload();
    const shot = async (page: string, name = page) => { await leyla.goto(`${site}/#/${page}`); await leyla.waitForTimeout(1100); await leyla.screenshot({ path: `docs/images/${lang}/${name}.png` }); };
    for (const page of ['map', 'today', 'path', 'friends', 'profile', 'growth']) await shot(page);
    // A skill with its panel open: goals, keys and branches.
    await leyla.goto(`${site}/#/map`); await leyla.waitForTimeout(900); await leyla.getByRole('button', { name: /^CSS/ }).first().click(); await leyla.waitForTimeout(700); await leyla.screenshot({ path: `docs/images/${lang}/skill.png` });
    await leyla.goto(`${site}/#/new`); await leyla.locator('form input').first().fill('Next.js'); await leyla.locator('form ol').evaluate((e) => { const card = e.parentElement!; card.scrollIntoView({ block: 'start' }); let p = card.parentElement; while (p && p.scrollTop === 0) p = p.parentElement; p?.scrollBy(0, -40); }); await leyla.waitForTimeout(500); await leyla.screenshot({ path: `docs/images/${lang}/chatgpt.png` });
    await leyla.setViewportSize({ width: 390, height: 800 });
    for (const page of ['today', 'map', 'path']) await shot(page, `phone-${page}`);
  }
  console.log('done');
} catch (e) { console.log(String(e).slice(0, 600)); process.exitCode = 1; } finally { await browser.close(); kids.forEach((k) => k.kill()); }
