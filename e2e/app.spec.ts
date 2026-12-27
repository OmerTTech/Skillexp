import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const noAi = 'http://localhost:4872';
const language = async (page: Page, lang: string) => {
  const menu = page.locator('[data-testid=language]:visible').first();
  await menu.waitFor();
  // Somebody new is asked for the language before anything else.
  if (!(await page.locator('[data-first-visit]').isVisible())) await menu.click();
  await page.locator(`[data-lang=${lang}]:visible`).click();
};
/** On a phone the menu shows the most used pages, the rest is behind "More". */
const menu = async (page: Page, name: string) => {
  const more = page.locator('.tab:visible', { hasText: 'More' });
  if (await more.count()) await more.click();
  await page.locator(`a:visible`, { hasText: name }).last().click();
};
const start = async (page: Page, base = '') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}/`);
  await language(page, 'en');
  return errors;
};
const skill = (page: Page, name: string) => page.locator(`[data-id][aria-label^="${name},"]`);
/** The AI prompt is the recommended way; the AI of the site is the other one. */
const ownAi = (page: Page) => page.getByRole('button', { name: /^With the site’s own AI/ }).click();
/** Waits until the map stands still, so that a click lands where a person would see the skill. */
const still = async (page: Page, name: string) => {
  let last = '';
  await expect.poll(async () => { const b = JSON.stringify(await skill(page, name).locator('.face').boundingBox()); const same = b === last; last = b; return same; }, { intervals: [120] }).toBe(true);
};

test('ready-made map: double-click centres, complete earns XP, undo, survives a reload @phone', async ({ page, isMobile }) => {
  const errors = await start(page);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  const branch = page.locator('[data-id]:not([aria-label^="Guitar,"])').first();
  await expect(branch).toBeVisible();
  const name = (await branch.getAttribute('aria-label'))!.split(',')[0]!;
  await still(page, name);
  if (isMobile) { await skill(page, name).locator('.face').tap({ force: true }); await skill(page, name).locator('.face').tap({ force: true }); } else await skill(page, name).locator('.face').dblclick({ force: true });
  await expect(page.locator('[aria-current=location]')).toHaveText(name);
  await page.goto('/#/today');
  await page.locator('main li a').first().click();
  const open = page.locator('.node.available').last();
  await still(page, (await open.getAttribute('aria-label'))!.split(',')[0]!);
  await open.locator('.face').click({ force: true });
  await page.getByRole('button', { name: 'I finished this' }).click();
  await expect(page.getByText(/^Completed\+\d+ XP/)).toBeVisible();
  await expect(page.locator('.node.done')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.node.done')).toHaveCount(0);
  await page.getByRole('button', { name: 'I finished this' }).click();
  await expect(page.locator('.node.done')).toHaveCount(1);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.locator('.node.done')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('first visit: the language is asked once, and closing the question means English @phone', async ({ page, context }) => {
  await page.goto('/');
  const ask = page.getByRole('dialog', { name: 'Choose your language' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Azərbaycanca' }).click();
  await expect(ask).toBeHidden();
  await expect(page.locator('html')).toHaveAttribute('lang', 'az');
  await page.reload();
  await expect(page.locator('[data-testid=language]:visible').first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await context.clearCookies(); await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(ask).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.locator('[data-testid=language]:visible').first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a map in any other language', async ({ page }) => {
  const errors = await start(page);
  await ownAi(page);
  await page.getByLabel('Subject').fill('Chess');
  await page.getByRole('button', { name: 'Other language' }).click();
  const box = page.getByRole('combobox', { name: 'Other language' }), create = page.getByRole('button', { name: 'Create my map' });
  await expect(create).toBeDisabled();
  await box.fill('123'); await expect(create).toBeDisabled();
  await box.fill('Deutsch');
  const asked = page.waitForRequest('**/api/ai/map');
  await create.click();
  expect((await asked).postDataJSON()).toMatchObject({ lang: 'Deutsch' });
  await expect(skill(page, 'Tactics')).toBeVisible();
  // It was asked for in this language, so nobody offers to translate it.
  await expect(page.getByText('Translate to')).toHaveCount(0);
  await page.reload();
  await expect(skill(page, 'Tactics')).toBeVisible();
  expect(errors).toEqual([]);
});

test('any subject: AI draws the map, and opening an empty skill grows its branches', async ({ page }) => {
  const errors = await start(page);
  await ownAi(page);
  await page.getByLabel('Subject').fill('Chess');
  await page.getByRole('button', { name: 'Create my map' }).click();
  await expect(skill(page, 'Tactics')).toBeVisible();
  await expect(skill(page, 'Forks')).toBeVisible();
  await still(page, 'Openings');
  await skill(page, 'Openings').locator('.face').dblclick({ force: true });
  await expect(skill(page, 'Italian Game')).toBeVisible();
  await expect(skill(page, 'Sicilian Defence')).toBeVisible();
  expect(errors).toEqual([]);
});

test('keys press the buttons of the selected skill', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  await still(page, 'Drawing');
  const panel = page.locator('[data-panel]'), open = panel.getByRole('button', { name: 'Started', exact: true });
  await page.goto('/#/path');
  await page.locator('.stop').first().click();
  await page.keyboard.press('2');
  await expect(open).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('3');
  await expect(open).toHaveAttribute('aria-pressed', 'false');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/keys.png` });
  await page.keyboard.press('e');
  await expect(page.getByRole('dialog')).toBeVisible();
  // Behind an open window the keys are silent.
  await page.keyboard.press('k');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'I already know this' })).toBeVisible();
  // The same key on a keyboard with other letters.
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'л', code: 'KeyK', bubbles: true })));
  await expect(panel.getByRole('button', { name: 'Undo completion' })).toBeVisible();
  await page.keyboard.press('o');
  await expect(panel.getByRole('button', { name: 'I already know this' })).toBeVisible();
  // On the map the key brings a closed panel back.
  await page.keyboard.press('m');
  await expect(page).toHaveURL(/#\/map/);
  await expect(panel).toHaveCount(0);
  await page.keyboard.press('c');
  await expect(panel.getByRole('button', { name: 'Undo completion' })).toBeVisible();
  await page.keyboard.press('p');
  await expect(page).toHaveURL(/#\/path/);
});

test('finishing a skill with branches asks whether everything below is known too, and steps go back and forth @phone', async ({ page }) => {
  const errors = await start(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Frontend development', exact: true }).click();
  await still(page, 'Frontend development');
  const panel = page.locator('[data-panel]'), box = page.getByRole('dialog'), pct = panel.locator('header strong');
  const find = async (name: string) => {
    const search = page.getByRole('searchbox');
    if (!(await search.isVisible())) await page.getByRole('button', { name: 'Find a skill' }).click();
    await search.fill(name);
    await page.getByRole('listitem').filter({ hasText: name }).first().getByRole('button').click();
    await expect(panel.getByRole('heading', { name, exact: true })).toBeVisible();
  };
  await find('HTML');
  await page.keyboard.press('k');
  await expect(box.getByRole('button', { name: /^Only HTML/ })).toBeFocused();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/whole.png` });
  // Space takes the first choice: the skill alone.
  await page.keyboard.press('Space');
  await expect(box).toHaveCount(0);
  await expect(pct).toHaveText('100%');
  await find('Semantic HTML');
  await expect(pct).toHaveText('0%');
  await page.keyboard.press('Control+z');
  await find('HTML');
  await expect(pct).toHaveText('0%');
  await page.keyboard.press('Control+y');
  await expect(pct).toHaveText('100%');
  await page.keyboard.press('Control+z');
  await expect(pct).toHaveText('0%');
  // 2: really everything.
  await page.keyboard.press('k');
  await page.keyboard.press('2');
  await expect(page.getByText(/skills are at 100%/)).toBeVisible();
  await find('Semantic HTML');
  await expect(pct).toHaveText('100%');
  await page.keyboard.press('Control+z');
  await expect(pct).toHaveText('0%');
  await page.keyboard.press('Control+Shift+z');
  await expect(pct).toHaveText('100%');
  expect(errors).toEqual([]);
});

test('full screen shows only the map, and a second button centres it @phone', async ({ page }, info) => {
  const errors = await start(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Frontend development', exact: true }).click();
  await still(page, 'Frontend development');
  const levels = page.getByRole('group', { name: 'Levels' }), menu = page.getByRole('link', { name: 'My maps' });
  const middle = async () => { const b = (await page.getByRole('button', { name: /^Frontend development/ }).last().boundingBox())!; return b.x + b.width / 2; };
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect(levels).toHaveCount(0);
  // The size of the window itself: a test browser may change it when it goes full screen.
  const room = () => page.evaluate(() => { const r = document.querySelector('svg[aria-label="Skill map"]')!.getBoundingClientRect(); return [r.x, r.y, Math.round(r.width - innerWidth), Math.round(r.height - innerHeight)].join(); });
  await expect.poll(room).toBe('0,0,0,0');
  const view = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  if (process.env.SHOT) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.env.SHOT}/full-${info.project.name}.png` }); }
  // Dragged away, the centre button brings it back.
  await page.mouse.move(view.width / 2, view.height * 0.86); await page.mouse.down(); await page.mouse.move(view.width / 2 - 130, view.height * 0.86, { steps: 6 }); await page.mouse.up();
  const away = await middle();
  await page.getByRole('button', { name: 'Centre the map' }).click();
  await expect.poll(async () => Math.abs((await middle()) - away)).toBeGreaterThan(60);
  // Windows still open on top of it.
  await page.getByRole('button', { name: /^HTML/ }).first().click();
  const panel = page.locator('[data-panel]');
  await expect(panel.getByRole('heading', { name: 'HTML', exact: true })).toBeVisible();
  await page.keyboard.press('c');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Only HTML/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Leave full screen' }).click();
  await expect(levels).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.keyboard.press('t');
  await expect(levels).toHaveCount(0);
  await page.keyboard.press('t');
  await expect(levels).toBeVisible();
  if (!info.project.use.isMobile) await expect(menu).toBeVisible();
  expect(errors).toEqual([]);
});

test('Expert deepens the whole map: new skills hang on the old ones @phone', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: (x: string) => { (window as unknown as { copied: string }).copied = x; return Promise.resolve(); } } }));
  const errors = await start(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Frontend development', exact: true }).click();
  await still(page, 'Frontend development');
  const all = page.getByRole('group', { name: 'Levels' }).getByRole('button', { name: /^All/ }), before = Number((await all.innerText()).replace(/\D/g, ''));
  expect(before).toBeGreaterThan(200);
  await page.getByRole('group', { name: 'Levels' }).getByRole('button', { name: /^Expert/ }).click();
  await page.getByRole('button', { name: 'Deepen to expert level' }).click();
  const box = page.getByRole('dialog');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/deep.png` });
  await box.getByRole('button', { name: 'Copy the prompt' }).click();
  const prompt = await page.evaluate(() => (window as unknown as { copied: string }).copied);
  expect(prompt).toContain(`A skill map of ${before} skills`);
  expect(prompt).toContain('  - Semantic HTML {');
  await box.getByLabel('Paste the answer here').fill('- HTML {1; 5-9; core}\n  - Semantic HTML {1; 1-2; core}\n    - Accessible name computation {4; 1-2; optional}\n- Browser internals {4; 9-20; optional}\n  - Compositor layers {4; 2-3; optional}');
  await box.getByRole('button', { name: 'Add the branches' }).click();
  await expect(box).toHaveCount(0);
  await expect(all).toContainText(String(before + 3));
  await expect(page.getByRole('button', { name: /^Browser internals/ }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

function pdf(lines: string[]): Buffer {
  const text = `BT /F1 12 Tf 60 760 Td 18 TL ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`;
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return p; });
  const x = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
async function docx(lines: string[]): Promise<Buffer> {
  const Zip = createRequire(createRequire(import.meta.url).resolve('mammoth'))('jszip');
  const z = new Zip(), xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  z.file('[Content_Types].xml', `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  z.file('_rels/.rels', `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file('word/document.xml', `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines.map((l) => `<w:p><w:r><w:t>${l}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`);
  return z.generateAsync({ type: 'nodebuffer' });
}

test('course files without AI: a PDF and a DOCX become one map with two branches', async ({ page }) => {
  const errors = await start(page, noAi);
  await page.getByTestId('files').setInputFiles([
    { name: 'algebra.pdf', mimeType: 'application/pdf', buffer: pdf(['1. Vectors', '1.1 Dot product', '1.2 Cross product', '2. Matrices', '2.1 Determinant']) },
    { name: 'physics.docx', mimeType: 'application/octet-stream', buffer: await docx(['1. Kinematics', '1.1 Velocity', '2. Dynamics', '2.1 Newton laws']) },
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') },
  ]);
  await expect(page.getByText(/characters read/)).toHaveCount(2);
  await expect(page.getByText(/cannot be read/)).toBeVisible();
  await page.getByLabel('Subject').fill('First semester');
  await page.getByRole('button', { name: 'Create the map' }).click();
  for (const n of ['algebra', 'physics', 'Matrices', 'Kinematics']) await expect(skill(page, n)).toBeVisible();
  expect(errors).toEqual([]);
});

test('course files with AI are only sent after consent', async ({ page }) => {
  await start(page);
  const sent: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/ai/map')) sent.push(r.postData() ?? ''); });
  await page.getByTestId('files').setInputFiles({ name: 'bio.pdf', mimeType: 'application/pdf', buffer: pdf(['Week 1 Cells and their structure', 'Week 2 PHOTOSYNTHESIS-MARKER', 'Week 3 Genetics and heredity']) });
  await expect(page.getByText(/characters read/)).toBeVisible();
  const create = page.getByRole('button', { name: 'Create my map' });
  await expect(create).toBeDisabled();
  await page.getByLabel(/I agree/).check();
  await create.click();
  await expect(skill(page, 'Photosynthesis')).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain('PHOTOSYNTHESIS-MARKER');
});

test('learning path: finish a skill, practise, open the chest @phone', async ({ page }) => {
  const errors = await start(page, noAi);
  await page.getByLabel('Paste the answer here').fill('Knots\n  Bowline\n  Reef knot\nSails\n  Tacking');
  await page.getByLabel('Subject').fill('Sailing');
  await page.getByRole('button', { name: 'Create the map' }).click();
  await page.getByRole('link', { name: 'Path', exact: true }).first().click();
  for (const n of ['Bowline', 'Reef knot']) {
    await page.getByRole('button', { name: `${n}, Ready to start` }).click();
    await page.getByRole('button', { name: 'I finished this' }).click();
    await page.getByRole('button', { name: 'Close' }).click();
  }
  await page.getByRole('button', { name: 'Practice, Ready to start' }).first().click();
  await page.getByRole('button', { name: 'I finished the practice' }).click();
  await page.getByRole('button', { name: 'Chest, Ready to start' }).first().click();
  await page.getByRole('button', { name: 'Open the chest' }).click();
  await expect(page.getByText(/^Chest opened\+/)).toBeVisible();
  await menu(page, 'Growth');
  await expect(page.getByRole('heading', { name: 'Skill wheel' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('keyboard only: move, open, complete, go back up', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  const root = page.locator('.node.on');
  await still(page, 'Drawing');
  await root.focus();
  await page.keyboard.press('ArrowUp');
  const label = (await page.locator('.node.on').getAttribute('aria-label'))!.split(',')[0]!;
  expect(label).not.toBe('Drawing');
  await page.keyboard.press('Enter');
  await expect(page.locator('[aria-current=location]')).toHaveText(label);
  await page.keyboard.press('Backspace');
  await expect(page.locator('[aria-current=location]')).toHaveText('Drawing');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('c');
  await expect(page.locator('.node.done')).toHaveCount(0);
});

test('every page fits a phone and speaks all three languages @phone', async ({ page }) => {
  const errors = await start(page);
  await page.getByRole('button', { name: 'Drawing', exact: true }).click();
  for (const lang of ['az', 'tr', 'en']) {
    await language(page, lang);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    for (const p of ['today', 'map', 'path', 'growth', 'maps', 'settings', 'new']) {
      await page.goto(`/#/${p}`);
      await expect(page.locator('main')).not.toBeEmpty();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${lang} ${p}`).toBeLessThanOrEqual(0);
    }
  }
  expect(errors).toEqual([]);
});

test('works without the server after the first visit, also on pages never opened before', async ({ page }) => {
  const server = spawn('node', ['server/index.ts'], { env: { ...process.env, SKILLEXP_NO_ENV: '1', PORT: '4874' } });
  try {
    await expect.poll(() => fetch('http://localhost:4874/').then((r) => r.status, () => 0)).toBe(200);
    await start(page, 'http://localhost:4874');
    await page.getByRole('button', { name: 'Guitar', exact: true }).click();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForTimeout(500);
    server.kill();
    await expect.poll(() => fetch('http://localhost:4874/').then((r) => r.status, () => 0)).toBe(0);
    await page.reload();
    await expect(page.locator('.node').first()).toBeVisible();
    for (const [p, text] of [['path', 'Path: Guitar'], ['growth', 'Skill wheel'], ['settings', 'Your data']] as const) {
      await page.goto(`http://localhost:4874/#/${p}`);
      await expect(page.getByRole('heading', { name: text })).toBeVisible();
    }
  } finally { server.kill(); }
});

test('target date, recent activity and search @phone', async ({ page }) => {
  const errors = await start(page);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  await expect(page.locator('.node').first()).toBeVisible();
  const search = page.getByRole('searchbox');
  if (!(await search.isVisible())) await page.getByRole('button', { name: 'Find a skill' }).or(page.getByRole('button', { name: /search|find/i })).first().click();
  await search.fill('tuning');
  await page.getByRole('listitem').filter({ hasText: /tuning/i }).first().getByRole('button').click();
  await expect(page.getByRole('button', { name: /search|find/i }).or(search).locator('visible=true').first()).toBeVisible();
  await expect(page.getByRole('navigation').filter({ hasText: 'Guitar' }).locator('visible=true').first()).toBeVisible();
  await page.getByRole('button', { name: 'I finished this' }).or(page.locator('aside').getByRole('button', { name: /finished|complete|done/i })).first().click();
  await page.goto('/#/growth');
  await expect(page.getByRole('listitem').filter({ hasText: 'Completed' }).filter({ hasText: /\+\d+/ }).first()).toBeVisible();
  const day = new Date(Date.now() + 20 * 86_400_000), iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  await page.getByLabel('Exam or target date').fill(iso);
  await expect(page.getByText('20 days left.')).toBeVisible();
  await page.waitForTimeout(600);
  await page.reload();
  await page.goto('/#/today');
  await expect(page.getByText('20 days left.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('without a key: copy the prompt, paste the answer, get a map with levels @phone', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: (x: string) => { (window as unknown as { copied: string }).copied = x; return Promise.resolve(); } } }));
  const errors = await start(page, 'http://127.0.0.1:4872');
  await page.getByLabel('Subject', { exact: true }).fill('Chess');
  await page.getByRole('button', { name: 'Copy the prompt' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain('Subject: Chess');
  await page.getByLabel('Paste the answer here').fill('- Openings {1; 5-9}\n  - Italian Game {1; 2-3}\n- Endgames {2; 6-9}\n  - Rook endings {2; 3-4}');
  await page.getByRole('button', { name: 'Create the map' }).click();
  await expect(page.getByRole('button', { name: /^Openings/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Endgames.*Locked/i }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('ChatGPT: a detailed answer keeps goals and tasks, and one skill gets its branches the same way @phone', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: (x: string) => { (window as unknown as { copied: string }).copied = x; return Promise.resolve(); } } }));
  const errors = await start(page), copied = () => page.evaluate(() => (window as unknown as { copied: string }).copied);
  await page.goto('/#/new');
  await page.getByLabel('Subject', { exact: true }).fill('Chess');
  await page.getByRole('button', { name: 'Expert: everything', exact: true }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/chat-new.png`, fullPage: true });
  await page.getByRole('button', { name: 'Copy the prompt' }).click();
  expect(await copied()).toContain('1000 skills and more');
  await page.getByLabel('Paste the answer here').fill('```\n@title: Chess\n@levels: Club | Master\n@plan: Openings 9 | Endgames 2 | total 11\n- Openings {1; 5-9; core}\n  > Starts a game with a plan.\n  - Italian Game {1; 2-3; core}\n    > Plays the main line.\n    + Names the ideas behind the first five moves\n    ! Ten games: play it as White => five moves from memory | no lost pawn\n```\n```\n- Endgames {2; 6-9; recommended; after: Openings}\n  - Rook endings {2; 3-4; core}\n```\nDONE');
  await expect(page.getByText('4 skills found')).toBeVisible();
  await expect(page.getByText('The AI planned 11 skills and 4 have arrived.')).toBeVisible();
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(page).toHaveURL(/#\/map/);
  await expect(page.getByRole('button', { name: 'Club' }).first()).toBeVisible();
  const search = page.getByRole('searchbox');
  if (!(await search.isVisible())) await page.getByRole('button', { name: 'Find a skill' }).click();
  await search.fill('Italian');
  await page.getByRole('listitem').filter({ hasText: 'Italian Game' }).first().getByRole('button').click();
  const panel = page.locator('[data-panel]');
  await expect(panel.getByText('Names the ideas behind the first five moves')).toBeVisible();
  await expect(panel.getByText('Plays the main line')).toBeVisible();
  await panel.getByRole('button', { name: 'New branches: With an AI prompt' }).click();
  const box = page.getByRole('dialog');
  await box.getByRole('button', { name: 'Copy the prompt' }).click();
  expect(await copied()).toContain('Skill to open: Italian Game');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/chat-branch.png` });
  await box.getByLabel('Paste the answer here').fill('- Italian Game {1; 2-3; core}\n  - Giuoco Piano {1; 1-2; core}\n    + Knows why c3 is played\n  - Evans Gambit {2; 1-2; optional}');
  await box.getByRole('button', { name: 'Add the branches' }).click();
  await expect(box).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /Giuoco Piano/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('ChatGPT gives one large file: all of its 3000 skills are on the map @phone', async ({ page }) => {
  const errors = await start(page);
  await page.goto('/#/new');
  // Without maps the first page shows the same form. A file given while one page makes way for the other would go to the old one.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Choose the file' })).toBeVisible();
  let n = 0;
  const lines = ['@title: Everything', '@levels: First | Second | Third', '@plan: all 3000 | total 3000'];
  for (let a = 0; n < 3000; a++) { lines.push(`- #${++n} Branch ${a} {1; 5-9; core}`); for (let b = 0; b < 8 && n < 3000; b++) { lines.push(`  - #${++n} Group ${a} ${b} {2; 1-2; core}`); for (let c = 0; c < 8 && n < 3000; c++) lines.push(`    - #${++n} Skill ${a} ${b} ${c} {3; 1-2; core}`); } }
  await page.getByTestId('answer-file').setInputFiles({ name: 'skillexp.txt', mimeType: 'text/plain', buffer: Buffer.from(lines.join('\n')) });
  await expect(page.getByText('3,000 skills found')).toBeVisible();
  // The map is finished: the AI of the site is not offered to draw a small one over it.
  await expect(page.getByRole('button', { name: 'Let AI draw a new one' })).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/file.png`, fullPage: true });
  const t = Date.now();
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await still(page, 'Everything');
  const took = Date.now() - t;
  await expect(page.getByRole('group', { name: 'Levels' }).getByRole('button', { name: /^All/ })).toContainText('3,000');
  const frame = await page.evaluate(() => new Promise<number>((done) => { const at: number[] = []; const step = (x: number) => { at.push(x); if (at.length < 40) requestAnimationFrame(step); else done((at.at(-1)! - at[0]!) / 39); }; requestAnimationFrame(step); }));
  console.log(`3000 skills: open ${took} ms, ${Math.round(frame)} ms a frame`);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/map3000.png` });
  await page.reload();
  await expect(page.getByRole('group', { name: 'Levels' }).getByRole('button', { name: /^All/ })).toContainText('3,000');
  expect(errors).toEqual([]);
});

test('when AI fails, a pasted list is still there and becomes a map without it', async ({ page }) => {
  await start(page);
  await page.goto('/#/new');
  await page.reload();
  await page.getByLabel('Subject', { exact: true }).fill('Music');
  await page.getByLabel('Paste the answer here').fill('- Rhythm\n  - Notes\n  - Rests\n- Harmony\n  - Chords\n  - Scales');
  await page.route('**/api/ai/map', (r) => r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"failed"}' }));
  await ownAi(page);
  await page.getByRole('button', { name: 'Let AI draw a new one' }).click();
  await expect(page.getByRole('alert')).toContainText('The 6 skills of your list are still here');
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(skill(page, 'Rhythm')).toBeVisible();
});

test('path: a stop with skills of its own opens them in place, and a second press goes into it @phone', async ({ page }) => {
  const errors = await start(page);
  await page.getByRole('button', { name: 'Frontend development', exact: true }).click();
  await expect(page.locator('[data-id]').first()).toBeVisible();
  await page.goto('/#/path');
  const deep = page.locator('.stop.deep').first();
  await expect(deep).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.stop.inner')).toHaveCount(0);
  await deep.click();
  await expect(deep).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.stop.inner').first()).toBeVisible();
  await page.waitForTimeout(600);
  await deep.click();
  await expect(page.locator('.stop.inner')).toHaveCount(0);
  await page.waitForTimeout(600);
  await deep.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.stop.inner').first()).toBeVisible();
  await page.waitForTimeout(600);
  // The panel comes by its own link. Escape closes it first, then the opened skills.
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Make a learning path/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.stop.inner')).toHaveCount(0);
  await page.waitForTimeout(600);
  const before = page.url();
  await deep.dblclick();
  await expect.poll(() => page.url()).not.toBe(before);
  await expect(page.locator('.stop').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('path: skills inside an opened skill open in place too, as deep as the map goes @phone', async ({ page }) => {
  const errors = await start(page);
  await page.goto('/#/new');
  await page.reload();
  await page.getByLabel('Subject', { exact: true }).fill('Backend');
  await page.getByLabel('Paste the answer here').fill('- Language\n  - Basics\n    - Values\n      - Numbers\n        - Integers\n        - Floats\n      - Strings\n    - Functions\n      - Closures\n  - Async work\n    - Promises\n- Data\n  - SQL\n    - Joins');
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(skill(page, 'Language')).toBeVisible();
  await page.goto('/#/path');
  const stop = (n: string) => page.locator(`.stop[aria-label^="${n},"]`), path = page.url();
  for (const [press, shown] of [['Basics', 'Values'], ['Values', 'Numbers'], ['Numbers', 'Integers']] as const) {
    await expect(stop(shown)).toHaveCount(0);
    await stop(press).click();
    await expect(stop(shown)).toBeVisible();
    await expect(stop(press)).toHaveAttribute('aria-expanded', 'true');
  }
  // Nothing lies on top of something else.
  const tops = await page.locator('.stop.inner').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().top));
  tops.slice(1).forEach((y, i) => expect(y - tops[i]!).toBeGreaterThan(70));
  if (process.env.SHOT) { await stop('Numbers').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOT}/deep-${test.info().project.name}.png` }); }
  // A neighbour opens without closing the first one, so the pressed button stays where it is.
  const y = (await stop('Functions').boundingBox())!.y, scroll = () => page.locator('[data-now]').first().evaluate((e) => e.closest('.overflow-y-auto')!.scrollTop), before = await scroll();
  await stop('Functions').click();
  await expect(stop('Closures')).toBeVisible();
  await expect(stop('Integers')).toHaveCount(1);
  expect(Math.abs((await stop('Functions').boundingBox())!.y + (await scroll()) - y - before)).toBeLessThan(8);
  // Closing a skill closes what is open inside it, also for the next time.
  await stop('Values').click();
  await expect(stop('Numbers')).toHaveCount(0);
  await page.waitForTimeout(600);
  await stop('Values').click();
  await expect(stop('Numbers')).toBeVisible();
  await expect(stop('Integers')).toHaveCount(0);
  await page.waitForTimeout(600);
  await stop('Numbers').dblclick();
  await expect.poll(() => page.url()).not.toBe(path);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Numbers');
  expect(errors).toEqual([]);
});

test('path: a long path opens where the person stopped @phone', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Frontend development', exact: true }).click();
  await expect(page.locator('[data-id]').first()).toBeVisible();
  // Each round finishes everything on the way to the next open step.
  for (let i = 0; i < 6; i++) {
    await page.goto('/#/');
    await expect(page.locator('.stop')).toHaveCount(0);
    await page.goto('/#/path');
    const now = page.locator('[data-now] .stop').first();
    await expect(now).toBeInViewport();
    const label = await now.getAttribute('aria-label');
    await now.click();
    const practice = page.getByRole('dialog'), details = page.getByRole('button', { name: 'Details', exact: true });
    if (await practice.isVisible()) break;
    if (await details.isVisible()) await details.click();
    await page.keyboard.press('k');
    await page.waitForTimeout(200);
    if (await practice.isVisible()) await page.keyboard.press('2');
    await expect(page.locator('[data-now] .stop').first()).not.toHaveAttribute('aria-label', label!);
    await page.keyboard.press('Escape');
  }
  await page.goto('/#/');
  await expect(page.locator('.stop')).toHaveCount(0);
  await page.goto('/#/path');
  await expect(page.locator('[data-now] .stop').first()).toBeInViewport();
  expect(await page.locator('[data-now]').first().evaluate((e) => e.closest('.overflow-y-auto')!.scrollTop)).toBeGreaterThan(0);
});

test('map check: a hasty answer is named as such, and the repair prompt can be copied @phone', async ({ page }) => {
  const errors = await start(page);
  await page.goto('/#/new');
  await page.reload();
  const hours = ['1-3', '2-4', '3-6', '4-8', '6-12'];
  const text = `@title: Backend\n${Array.from({ length: 9 }, (_, b) => `- Branch ${b} {1; 18-30; core}\n${[0, 0, 1, 1, 2, 3, 4].map((l, i) => `  - Skill ${b}.${i} {${l + 1}; ${hours[l]}; core}`).join('\n')}`).join('\n')}`;
  await page.getByLabel('Hours per week (optional)').fill('2');
  const day = new Date(Date.now() + 70 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Target date (optional)').fill(day);
  await page.getByLabel('Paste the answer here').fill(text);
  const check = page.getByTestId('map-check');
  await expect(check).toContainText('Levels and hours follow a pattern');
  await expect(check).toContainText('only 0 of 72');
  await expect(check).toContainText('and you have 20');
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x: string) => { (window as unknown as { got: string }).got = x; return Promise.resolve(); } } }); });
  await check.getByRole('button', { name: 'Copy the repair prompt' }).click();
  expect(await page.evaluate(() => (window as unknown as { got: string }).got)).toContain('0 of 72 skills');
  if (process.env.SHOT) await check.screenshot({ path: `${process.env.SHOT}/check-${test.info().project.name}.png` });
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(skill(page, 'Branch 0')).toBeVisible();
  // The hours given above are already the plan of the week.
  await page.goto('/#/');
  await expect(page.getByTestId('week')).toContainText('2 hours a week');
  expect(errors).toEqual([]);
});

test('week plan, study timer and interview work together @phone', async ({ page }) => {
  const errors = await start(page);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  await expect(page.locator('[data-id]').first()).toBeVisible();
  await page.goto('/#/');
  const week = page.getByTestId('week');
  await week.getByRole('button', { name: '5 h', exact: true }).click();
  await expect(week).toContainText('5 hours a week');
  await expect(week.locator('li').first()).toBeVisible();

  // The timer starts in the panel, stays on every page and survives a reload.
  await page.goto('/#/path');
  const first = page.locator('.stop:not(.deep)').first(), name = (await first.getAttribute('aria-label'))!.split(',')[0]!;
  await first.click();
  await page.getByRole('button', { name: 'Start timer' }).click();
  const timer = page.getByTestId('timer').locator('visible=true');
  await expect(timer).toContainText(name);
  await page.evaluate(() => { const k = 'skillexp.timer', r = JSON.parse(localStorage.getItem(k)!) as { at: number }; localStorage.setItem(k, JSON.stringify({ ...r, at: r.at - 40 * 60_000 })); });
  await page.reload();
  await expect(timer).toContainText(/40:\d\d/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/timer-${test.info().project.name}.png` });
  await timer.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('40 minutes saved')).toBeVisible();
  await expect(timer).toHaveCount(0);

  // Three finished skills are enough for an interview.
  for (let i = 0; i < 3; i++) {
    await page.goto('/#/');
    await expect(page.locator('.stop')).toHaveCount(0);
    await page.goto('/#/path');
    await page.locator('.stop:not(.done):not(.locked):not(.deep)').first().click();
    await page.keyboard.press('c');
    await expect(page.locator('.stop.done')).toHaveCount(i + 1);
  }
  await page.goto('/#/');
  await expect(week).toContainText('40 min');
  await expect(week).toContainText('The plan for this week is done');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/week-${test.info().project.name}.png`, fullPage: true });
  await page.goto('/#/growth');
  await expect(page.getByText(/Finished skills with measured time: 1/)).toBeVisible();
  await page.getByRole('button', { name: 'Start an interview' }).click();
  await page.getByLabel('Paste the answer here').fill(`You did well.\n- ${name} {weak}`);
  await expect(page.getByRole('dialog').getByRole('status')).toContainText(name);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/interview-${test.info().project.name}.png` });
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Interview saved, to review: 1')).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByText('Time to review').first()).toBeVisible();
  expect(errors).toEqual([]);
});

/** A browser that hears what the test says. */
const hearing = (page: Page) => page.addInitScript(() => {
  class Ear { continuous = false; interimResults = false; lang = ''; onresult?: (e: unknown) => void; onerror?: (e: unknown) => void; onend?: () => void;
    start() { (window as unknown as { ear: Ear }).ear = this; }
    stop() { setTimeout(() => this.onend?.(), 10); }
    abort() { /* nothing to end */ } }
  Object.assign(window, { SpeechRecognition: Ear, webkitSpeechRecognition: Ear });
});
const say = (page: Page, text: string, final = true) => page.evaluate(([x, isFinal]) => { (window as unknown as { ear: { onresult(e: unknown): void } }).ear.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: x }], { isFinal })] }); }, [text, final] as const);
/** Three finished skills of the guitar map. */
const finished = async (page: Page) => {
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  await expect(page.locator('[data-id]').first()).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await page.goto('/#/');
    await expect(page.locator('.stop')).toHaveCount(0);
    await page.goto('/#/path');
    await page.locator('.stop:not(.done):not(.locked):not(.deep)').first().click();
    await page.keyboard.press('c');
    await expect(page.locator('.stop.done')).toHaveCount(i + 1);
  }
};

test('interview with the AI of the site: typed, spoken and skipped answers, then a verdict on each @phone', async ({ page }) => {
  await hearing(page);
  const errors = await start(page);
  await finished(page);
  await page.goto('/#/growth');
  await page.getByRole('button', { name: 'Start an interview' }).click();
  const box = page.getByRole('dialog');
  // A question of the chat is not a result, and the message says what to do.
  await box.getByLabel('Paste the answer here').fill('Let us begin. Question 1 of 10: how would you hold the pick, and why exactly like that?');
  await expect(box.getByRole('alert')).toContainText('This is a question from the interview, not its result');
  await ownAi(page);
  await box.getByRole('button', { name: 'Prepare the questions' }).click();
  await expect(box).toContainText('Question 1 / 3');
  await box.getByLabel('Your answer').fill('First I would tune it.');
  await box.getByRole('button', { name: 'Speak' }).click();
  await say(page, 'Then I', false);
  await expect(box).toContainText('Then I');
  await say(page, 'Then I would listen.');
  await expect(box.getByLabel('Your answer')).toHaveValue('First I would tune it. Then I would listen.');
  // Words that are still being heard are not lost by going on.
  await say(page, 'And play.', false);
  await box.getByRole('button', { name: 'Next question' }).click();
  await expect(box).toContainText('Question 2 / 3');
  await expect(box.getByLabel('Your answer')).toHaveValue('');
  await box.getByRole('button', { name: 'Previous' }).click();
  await expect(box.getByLabel('Your answer')).toHaveValue('First I would tune it. Then I would listen. And play.');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/talk-${test.info().project.name}.png` });
  await box.getByRole('button', { name: 'Next question' }).click();
  await box.getByLabel('Your answer').fill('I count aloud.');
  // Closing the window keeps the answers.
  await box.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Start an interview' }).click();
  await expect(box.getByLabel('Your answer')).toHaveValue('I count aloud.');
  await box.getByRole('button', { name: 'Next question' }).click();
  await box.getByRole('button', { name: 'Check my answers' }).click();
  await expect(box).toContainText('A fair start.');
  await expect(box).toContainText('Nothing was said.');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/verdict-${test.info().project.name}.png` });
  await box.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Interview saved, to review: 1')).toBeVisible();
  expect(errors).toEqual([]);
});

test('every AI window offers a prompt: goals and tasks, a practice answer, a translation @phone', async ({ page }) => {
  await hearing(page);
  const errors = await start(page);
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x: string) => { (window as unknown as { got: string }).got = x; return Promise.resolve(); } } }); });
  const copied = () => page.evaluate(() => (window as unknown as { got: string }).got);
  await page.getByLabel('Subject', { exact: true }).fill('Cooking');
  await page.getByLabel('Paste the answer here').fill('- Knife\n  - Hold it\n  - Slice\n- Heat\n  - Fry\n  - Boil');
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(skill(page, 'Knife')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/path'; });
  await page.locator('.stop[aria-label^="Hold it,"]').click();
  const panel = page.locator('[data-panel]'), box = page.getByRole('dialog');
  await panel.getByRole('button', { name: 'Get goals and tasks: With an AI prompt' }).click();
  await box.getByRole('button', { name: 'Copy the prompt' }).click();
  expect(await copied()).toContain('Skill: Hold it');
  await box.getByLabel('Paste the answer here').fill('```json\n{"summary":"Holds a knife safely.","objectives":["Shows the pinch grip"],"practices":[{"title":"Grip","detail":"Hold it for a minute","criteria":["No finger on the blade"]}]}\n```');
  await expect(box.getByRole('status')).toContainText('Shows the pinch grip');
  await box.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel.getByText('Shows the pinch grip')).toBeVisible();

  await panel.getByRole('button', { name: /^Practise/ }).first().click();
  await expect(box).toContainText('First type or speak your answer.');
  await box.getByRole('button', { name: 'Speak' }).click();
  await say(page, 'I pinch the blade.');
  await expect(box.locator('textarea').first()).toHaveValue('I pinch the blade.');
  await box.getByRole('button', { name: 'Stop', exact: true }).click();
  await box.getByRole('button', { name: 'Have your answer checked by AI: With an AI prompt' }).click();
  await box.getByRole('button', { name: 'Copy the prompt' }).click();
  expect(await copied()).toContain('I pinch the blade.');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/practice-${test.info().project.name}.png` });
  await box.getByRole('button', { name: 'Close' }).click();
  expect(errors).toEqual([]);
});

test('a map of 800 skills opens quickly', async ({ page }) => {
  const errors = await start(page);
  await page.goto('/#/new');
  await page.getByLabel('Subject', { exact: true }).fill('Everything');
  const text = Array.from({ length: 16 }, (_, a) => [`- Branch ${a} {1; 5-9; core}`, ...Array.from({ length: 7 }, (_, b) => [`  - Skill ${a} ${b} {2; 1-2; core}`, ...Array.from({ length: 6 }, (_, c) => `    - Part ${a} ${b} ${c} {3; 1-2; core}\n      > What it is for.\n      + A goal that can be checked\n      ! Task ${c}: do it => sign`)].join('\n'))].join('\n')).join('\n');
  // Playwright's own typing takes half a minute for this much text, a real paste a third of a second.
  await page.getByLabel('Paste the answer here').evaluate((e: HTMLTextAreaElement, x) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(e, x); e.dispatchEvent(new Event('input', { bubbles: true })); }, text);
  const t = Date.now();
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Branch 3/ }).first()).toBeVisible();
  console.log('   800 skills:', Date.now() - t, 'ms');
  expect(Date.now() - t).toBeLessThan(8000);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Branch 3/ }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('a new version: starts by itself after a refresh, and asks somebody who is busy @phone', async ({ page }) => {
  let version = 1;
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname, file = `dist-hosted${path === '/' ? '/index.html' : path}`;
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    const type = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' }[file.split('.').pop()!] ?? 'application/octet-stream';
    let body: Buffer | string = readFileSync(file);
    if (path === '/') body = String(body).replace('<head>', `<head><meta name="version" content="${version}">`);
    if (path === '/sw.js') body = String(body).replace(/'skillexp-\w+'/, `'skillexp-v${version}'`);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(body);
  }).listen(0, '127.0.0.1');
  try {
    await new Promise((r) => server.once('listening', r));
    const at = `http://localhost:${(server.address() as { port: number }).port}/`, shown = () => page.locator('meta[name=version]').getAttribute('content').catch(() => null);
    await page.goto(at);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50)); });
    expect(await shown()).toBe('1');
    await language(page, 'en');
    version = 2;
    await page.reload();
    await expect.poll(shown).toBe('2');
    // Somebody is typing when the third version arrives: nothing moves until they say so.
    await page.goto(`${at}#/new`);
    const subject = page.locator('form input').first();
    await subject.click(); await subject.fill('Chess');
    version = 3;
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    const notice = page.getByRole('status').filter({ has: page.getByRole('button') });
    await expect(notice).toBeVisible();
    await expect(subject).toHaveValue('Chess');
    expect(await shown()).toBe('2');
    await notice.getByRole('button').click();
    await expect.poll(shown).toBe('3');
  } finally { server.closeAllConnections(); server.close(); }
});

// In WebKit requests pass the service worker unseen by the test, and would reach the real Google.
test.describe(() => {
test.use({ serviceWorkers: 'block' });
test('published site: add a key once, AI draws the map right in the browser @phone', async ({ page }) => {
  const site = 'http://localhost:4875', key = `test-${'k'.repeat(30)}`;
  const sent: { url: string; key: string | undefined; body: string }[] = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  const chess = { title: 'Chess', domain: 'other', levels: ['Basics'], nodes: [{ title: 'Openings', level: 0, tier: 'core', children: [{ title: 'Italian Game', level: 0, tier: 'core' }] }, { title: 'Tactics', level: 0, tier: 'core', children: [] }] };
  let revoked = false;
  await page.route('https://generativelanguage.googleapis.com/**', async (r) => {
    const q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const used = q.headers()['x-goog-api-key'];
    if (used !== key || revoked) return r.fulfill({ status: 400, headers: cors, json: { error: { details: [{ reason: 'API_KEY_INVALID' }] } } });
    if (q.method() === 'GET') return r.fulfill({ headers: cors, json: { models: [] } });
    sent.push({ url: q.url(), key: used, body: q.postData() ?? '' });
    return r.fulfill({ headers: cors, json: { candidates: [{ content: { parts: [{ text: JSON.stringify(chess) }] } }] } });
  });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${site}/#/new`);
  await language(page, 'en');
  await ownAi(page);
  await page.getByRole('link', { name: 'Add a key' }).click();
  const gemini = page.getByRole('region', { name: 'Gemini' });
  await gemini.getByLabel('Gemini key').fill('x'.repeat(30));
  await gemini.getByRole('button', { name: 'Save' }).click();
  await expect(gemini.getByRole('alert')).toContainText('not accepted');
  await gemini.getByLabel('Gemini key').fill(`GEMINI_API_KEY="${key}"`);
  await gemini.getByRole('button', { name: 'Save' }).click();
  await expect(gemini.getByText('Key added')).toBeVisible();
  await page.reload();
  await expect(gemini.getByText('Key added')).toBeVisible();
  expect(await page.content()).not.toContain(key);

  await page.goto(`${site}/#/new`);
  await ownAi(page);
  await page.getByLabel('Subject').fill('Chess');
  await page.getByRole('button', { name: 'Create my map' }).click();
  await expect(skill(page, 'Tactics')).toBeVisible();
  await expect(skill(page, 'Openings')).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.url).not.toContain(key);
  expect(sent[0]!.body).not.toContain(key);
  // The key lives apart from everything a backup contains.
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => localStorage.getItem(k)!.includes('test-kkk')))).toEqual(['skillexp.ai']);

  revoked = true;
  await page.goto(`${site}/#/new`);
  await page.getByLabel('Subject').fill('Go');
  await page.getByRole('button', { name: 'Create my map' }).click();
  await expect(page.getByRole('alert')).toContainText('Remove it in Settings');
  await page.goto(`${site}/#/settings`);
  await gemini.getByRole('button', { name: /Remove key/ }).click();
  await expect(gemini.getByLabel('Gemini key')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('skillexp.ai'))).toBeNull();
  expect(errors).toEqual([]);
});
});

const site = 'http://localhost:4877';
const signIn = async (p: Page, name: string) => {
  await p.goto(`${site}/#/settings`);
  await p.getByRole('button', { name: 'Sign in with Google' }).click();
  await p.getByLabel('Name').fill(name);
  await p.getByRole('button', { name: 'Continue' }).click();
  await expect(p.getByText(`${name}@example.test`)).toBeVisible();
  await expect(p.getByText('Everything is saved in your account')).toBeVisible();
  expect(p.url()).not.toContain('code=');
};
const mapsHere = (p: Page) => p.evaluate(() => new Promise<string[]>((done) => { const r = indexedDB.open('atlarea'); r.onsuccess = () => { const k = r.result.transaction('kv').objectStore('kv').getAllKeys(); k.onsuccess = () => { r.result.close(); done(k.result.map(String).filter((x) => x.startsWith('map:'))); }; }; }));

test('accounts: progress follows the person to another device, and never mixes with somebody else @phone', async ({ page, browser }, info) => {
  test.setTimeout(60_000);
  const me = `ayan-${info.project.name}-${Date.now()}`, other = `murad-${info.project.name}-${Date.now()}`;
  // As a guest: a map and one finished skill, before there is an account.
  const errors = await start(page, site);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  await expect(page.locator('.node').first()).toBeVisible();
  await signIn(page, me);

  const second = await (await browser.newContext(info.project.use)).newPage();
  await start(second, site);
  await signIn(second, me);
  await second.goto(`${site}/#/maps`);
  await expect(second.getByText('Guitar').first()).toBeVisible();

  // Signing out empties the device but not the account; the next person starts with nothing.
  await second.goto(`${site}/#/settings`);
  await second.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await expect(second.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await signIn(second, other);
  await second.goto(`${site}/#/maps`);
  expect(await mapsHere(second)).toEqual([]);

  // Deleting the other account leaves this one alone.
  await second.goto(`${site}/#/settings`);
  await second.getByRole('button', { name: 'Delete account' }).click();
  await second.getByRole('button', { name: 'Yes, delete my account' }).click();
  await expect(second.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Everything is saved in your account')).toBeVisible();
  await page.goto(`${site}/#/maps`);
  await expect(page.getByText('Guitar').first()).toBeVisible();
  await second.context().close();
  expect(errors).toEqual([]);
});

test('accounts: a map larger than a row of the database reaches the other device whole', async ({ page, browser }, info) => {
  test.setTimeout(60_000);
  const me = `large-${info.project.name}-${Date.now()}`, errors = await start(page, site);
  await signIn(page, me);
  await page.goto(`${site}/#/new`);
  const lines = ['@title: Everything', '@levels: First | Second']; let n = 0;
  for (let a = 0; a < 75; a++) { lines.push(`- #${++n} Branch ${a} {1; 5-9; core}`); for (let b = 0; b < 79; b++) lines.push(`  - #${++n} Skill ${a} ${b} {2; 1-2; core}`, `    > ${'What a person can do once this is known. '.repeat(5)}`, `    + ${'A goal that can be checked by oneself. '.repeat(4)}`); }
  await page.getByTestId('answer-file').setInputFiles({ name: 'skillexp.txt', mimeType: 'text/plain', buffer: Buffer.from(lines.join('\n')) });
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(page).toHaveURL(/#\/map/);
  await page.goto(`${site}/#/settings`);
  await expect(page.getByText('Everything is saved in your account')).toBeVisible({ timeout: 20_000 });
  const second = await (await browser.newContext(info.project.use)).newPage();
  await start(second, site);
  await signIn(second, me);
  await second.goto(`${site}/#/maps`);
  await second.getByText('Everything', { exact: true }).first().click();
  await expect(second.getByRole('group', { name: 'Levels' }).getByRole('button', { name: /^All/ })).toContainText('6,000');
  await second.context().close();
  expect(errors).toEqual([]);
});

test('accounts: what the cloud does not have yet waits for its owner when somebody else signs in', async ({ page }, info) => {
  test.setTimeout(60_000);
  const me = `leyla-${info.project.name}-${Date.now()}`, other = `rauf-${info.project.name}-${Date.now()}`;
  const cut = () => page.route('**/rest/v1/**', (r) => r.abort()), back = () => page.unroute('**/rest/v1/**');
  const add = async (name: string) => { await page.goto(`${site}/#/new`); await page.locator('button[data-hue]').filter({ hasText: name }).click(); await expect(page.locator('.node').first()).toBeVisible(); };
  await start(page, site);
  await add('Guitar');
  await signIn(page, me);

  // The session is gone while something new has not been sent.
  await cut();
  await add('Drawing');
  await expect.poll(() => mapsHere(page)).toHaveLength(2);
  await page.evaluate(() => localStorage.removeItem('skillexp.auth'));
  await back();
  await page.reload();
  await signIn(page, other);
  expect(await mapsHere(page)).toEqual([]);
  await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, me);
  await expect.poll(() => mapsHere(page)).toHaveLength(2);

  // Signing out without a connection.
  await cut();
  await add('English');
  await expect.poll(() => mapsHere(page)).toHaveLength(3);
  await page.goto(`${site}/#/settings`);
  await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await expect.poll(() => mapsHere(page)).toEqual([]);
  await back();
  await signIn(page, me);
  await expect.poll(() => mapsHere(page)).toHaveLength(3);
});

test('email and password: open an account, sign out from the menu, wrong password, forgotten password @phone', async ({ page, isMobile }, info) => {
  const me = `mail${info.project.name}${info.retry}${Date.now().toString(36)}`.toLowerCase().replace(/\W/g, ''), mail = `${me}@example.test`;
  const door = page.getByRole('dialog'), open = () => page.locator('button:visible', { hasText: 'Sign in' }).first().click();
  const go = (name: string) => door.locator('form').getByRole('button', { name, exact: true }).click(), field = (name: string) => door.getByLabel(name, { exact: true });
  const leave = async () => {
    if (isMobile) await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    const ask = page.getByRole('dialog', { name: 'Sign out?' });
    await expect(ask).toContainText(mail);
    await ask.getByRole('button', { name: 'Sign out' }).click();
    await expect(ask).toBeHidden();
  };
  await start(page, site);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  await expect(page.locator('[data-id]').first()).toBeVisible();
  // Stands in for Cloudflare: answers a moment after it is drawn, with an answer that works once.
  await page.addInitScript(() => { Object.assign(window, { asked: 0, turnstile: { render(box: HTMLElement, o: { callback(t: string): void }) { (window as unknown as { asked: number }).asked++; box.textContent = 'check'; setTimeout(() => o.callback(`person-${Math.random()}`), 150); return 'w'; }, remove() {} } }); });
  // GitHub and Google lead to the same service; the stand-in shows its own form for both.
  await open(); await door.getByRole('button', { name: 'Sign in with GitHub' }).click();
  await expect(page.getByLabel('Name')).toBeVisible();
  expect(page.url()).toContain('provider=github');
  await page.goto(site);
  await open(); expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0);
  await go('No account? Create one');
  await field('Email').fill(mail); await field('Password').fill('short'); await go('Create account');
  await expect(door).toBeVisible();
  await field('Password').fill('first password');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/in-${info.project.name}.png` });
  await go('Create account');
  await expect(door).toBeHidden();
  await page.goto(`${site}/#/settings`);
  await expect(page.getByText('Everything is saved in your account')).toBeVisible();
  await page.goto(`${site}/#/maps`);
  await leave();
  await expect.poll(() => mapsHere(page)).toHaveLength(0);

  await open(); await go('No account? Create one');
  await field('Email').fill(mail); await field('Password').fill('another one'); await go('Create account');
  await expect(door.getByRole('alert')).toContainText('already an account');
  await go('Have an account? Sign in');
  await field('Password').fill('wrong password'); await go('Sign in');
  await expect(door.getByRole('alert')).toContainText('password is wrong');
  await go('Forgot your password?');
  await field('Email').fill('stranger@example.test'); await go('Send a code');
  await expect(door.getByRole('alert')).toContainText('could not send');
  await field('Email').fill(mail); await go('Send a code');
  await field('Code from the email').fill('000000'); await field('New password').fill('second password'); await field('New password again').fill('second pasword'); await go('Sign in');
  await expect(door.getByRole('alert')).toContainText('not the same');
  await field('New password again').fill('second password'); await go('Sign in');
  await expect(door.getByRole('alert')).toContainText('wrong or has expired');
  await field('Code from the email').fill('123 456'); await go('Sign in');
  await expect(door).toBeHidden();
  await expect.poll(() => mapsHere(page)).not.toHaveLength(0);
  await leave();
  await open(); await field('Email').fill(mail); await field('Password').fill('second password'); await go('Sign in');
  await expect(door).toBeHidden();
  await expect.poll(() => mapsHere(page)).not.toHaveLength(0);
});

test('AI of the site: no key to add, only an account @phone', async ({ page }, info) => {
  const errors = await start(page, site);
  await page.goto(`${site}/#/new`);
  await ownAi(page);
  await expect(page.getByText('Sign in to use the AI. No key needed.')).toBeVisible();
  await signIn(page, `ai${info.project.name}${info.retry}${Date.now().toString(36)}`.replace(/\W/g, ''));
  await expect(page.getByText('Use my own key')).toBeVisible();
  await page.goto(`${site}/#/new`);
  await ownAi(page);
  await page.getByLabel('Subject').fill('Chess');
  await page.getByRole('button', { name: 'Create my map' }).click();
  await expect(skill(page, 'Tactics')).toBeVisible();
  expect(errors).toEqual([]);
});

test('friends: request, shared streak, profile, and a map that is sent and accepted @phone', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const id = `${info.project.name}${info.retry}${Date.now().toString(36)}`.replace(/\W/g, ''), a = `a_${id}`.slice(0, 20), b = `b_${id}`.slice(0, 20);
  const one = await browser.newContext(), two = await browser.newContext(), A = await one.newPage(), B = await two.newPage();
  const errors: string[] = [];
  for (const p of [A, B]) p.on('pageerror', (e) => errors.push(e.message));
  for (const [p, handle, name] of [[A, a, 'Aysel'], [B, b, 'Babek']] as const) {
    await p.goto(`${site}/`); await language(p, 'en');
    await p.getByRole('button', { name: 'Guitar', exact: true }).click();
    await signIn(p, handle);
    await p.goto(`${site}/#/friends`);
    await p.getByLabel('Your name').fill(name);
    await p.getByLabel('User name').fill(handle);
    await p.getByRole('button', { name: 'Save' }).click();
    await expect(p.getByText(`@${handle}`)).toBeVisible();
  }
  await A.getByLabel('Your friend’s user name').fill('nobody_at_all');
  await A.getByRole('button', { name: 'Send a request' }).click();
  await expect(A.getByRole('alert')).toContainText('no user');
  // The invitation link leads to the profile, which stays closed until the request is accepted.
  await A.goto(`${site}/#/profile/${b}`);
  await expect(A.getByText('Only friends can see')).toBeVisible();
  await A.getByRole('button', { name: 'Send a request' }).click();
  await expect(A.getByText('Request sent')).toBeVisible();

  // Babek learns one small thing, Aysel does not. That is what she sees.
  await B.goto(`${site}/#/path`);
  await B.locator('.stop').first().click();
  await B.getByRole('button', { name: 'Started', exact: true }).click();
  await B.goto(`${site}/#/friends`); await B.reload();
  await expect(B.getByText('Aysel')).toBeVisible();
  await B.getByRole('button', { name: 'Accept' }).click();
  await expect(B.getByText('Not yet today')).toBeVisible();
  await expect(async () => { await A.goto(`${site}/#/friends`); await A.reload(); await expect(A.getByText('Learned today', { exact: true })).toBeVisible({ timeout: 4000 }); }).toPass({ timeout: 25_000 });
  await expect(A.getByText('Together: 0 days')).toBeVisible();

  // Links that could run code never reach the profile.
  await B.goto(`${site}/#/profile`);
  await B.getByRole('button', { name: 'Edit profile' }).click();
  await B.getByLabel('LinkedIn').fill('javascript:alert(1)');
  await B.getByRole('button', { name: 'Save' }).click();
  await expect(B.getByRole('alert')).toContainText('web address');
  await B.getByLabel('LinkedIn').fill('linkedin.com/in/babek');
  await B.getByRole('button', { name: 'Save' }).click();
  await expect(B.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://linkedin.com/in/babek');
  await A.getByRole('link', { name: 'Babek', exact: true }).click();
  await expect(A.getByRole('link', { name: 'LinkedIn' })).toBeVisible();

  await A.goto(`${site}/#/friends`);
  await A.getByRole('button', { name: 'Send a map' }).click();
  await A.getByRole('dialog').getByRole('button', { name: 'Guitar' }).click();
  await expect(A.getByText('Sent to Babek')).toBeVisible();
  await B.goto(`${site}/#/friends`); await B.reload();
  await expect(B.getByText('Aysel sent you a map')).toBeVisible();
  await B.getByRole('button', { name: 'Accept' }).click();
  await expect(B.locator('[data-id]').first()).toBeVisible();
  await expect.poll(() => mapsHere(B)).toHaveLength(2);
  await A.reload();
  await expect(A.getByText('Accepted', { exact: true })).toBeVisible();
  if (process.env.SHOTS) for (const [p, n] of [[A, 'a'], [B, 'b']] as const) { await p.goto(`${site}/#/friends`); await p.waitForTimeout(900); await p.screenshot({ path: `${process.env.SHOTS}/f-${info.project.name}-${n}.png` }); await p.goto(`${site}/#/profile`); await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOTS}/p-${info.project.name}-${n}.png` }); }
  expect(errors).toEqual([]);
  await one.close(); await two.close();
});

test('a small map leaves room for the buttons beside it @phone', async ({ page }) => {
  await start(page);
  for (const names of [['Knife', 'Heat', 'Salt'], ['Knife', 'Heat', 'Salt', 'Oil', 'Dough'], ['Knife', 'Heat']]) {
    await page.evaluate(() => { location.hash = '#/new'; });
    await page.getByLabel('Subject', { exact: true }).fill('Cooking');
    await page.getByLabel('Paste the answer here').fill(names.map((n) => `- ${n}`).join('\n'));
    await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
    await expect(page.locator('.node')).toHaveCount(names.length + 1);
    await expect.poll(() => page.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect(), tools = [...document.querySelectorAll('[aria-label="Zoom in"], [aria-label="Zoom out"]')].map(box);
      return [...document.querySelectorAll('.node .face')].map(box).filter((f) => tools.some((t) => t.width && f.right > t.left && f.left < t.right && f.bottom > t.top && f.top < t.bottom) || f.left < 0 || f.right > innerWidth).length;
    })).toBe(0);
  }
});

/** Opens the practice window of a skill on the path. */
const practise = async (p: Page, name: string) => {
  await p.locator(`.stop[aria-label^="${name},"]`).first().click();
  await p.locator('[data-panel]').getByRole('button', { name: /^Practise/ }).first().click();
  return p.getByRole('dialog');
};
test('practice: marked like an exam, the best result stays, key words only on demand @phone', async ({ page }) => {
  const errors = await start(page);
  await page.getByLabel('Subject', { exact: true }).fill('Cooking');
  await page.getByLabel('Paste the answer here').fill('- Knife\n- Heat');
  await page.getByRole('button', { name: 'Create from the list', exact: true }).click();
  await expect(skill(page, 'Knife')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/path'; });
  const box = await practise(page, 'Knife'), check = box.getByRole('button', { name: /With the site’s own AI$/ });
  await expect(box.getByText('Not yet')).toHaveCount(2);
  await expect(box.getByRole('checkbox')).toHaveCount(0);
  await expect(box.getByText('posture')).toHaveCount(0);
  await box.getByRole('button', { name: 'Key words' }).click();
  await expect(box.getByRole('listitem')).toHaveText(['posture', '→finger', '→tone']);
  await box.getByRole('button', { name: 'Hide the key words' }).click();
  await expect(box.getByText('posture')).toHaveCount(0);

  const field = box.getByLabel('Your answer or what you did (optional)'), result = box.locator('[role=status]').filter({ hasText: 'Correctness' });
  await field.fill('Pinch the blade.');
  await expect(check).toHaveClass(/ go/);
  await check.click();
  await expect(result).toContainText('83/100'); await expect(result).toContainText('−14The reason is missing. (Reasoning)'); await expect(result).toContainText('6/20');
  await field.fill('Pinch the blade, because it is steadier.');
  await check.click();
  await expect(box.getByText('A new best result!')).toBeVisible(); await expect(result).toContainText('No points lost.');
  await field.fill('Pinch it.');
  await check.click();
  const halves = box.locator('.grid-cols-2').first();
  await expect(halves).toHaveText(/My best result100\/100.*Result now83\/100/);
  // The better answer opens above the field for the new one.
  await box.getByRole('button', { name: 'Show the answer: Me' }).click();
  await expect(box.locator('textarea').first()).toHaveValue('Pinch the blade, because it is steadier.');
  await expect(box.locator('textarea').nth(1)).toHaveValue('Pinch it.');
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}/exam-${test.info().project.name}.png` });
  await page.reload();
  const again = await practise(page, 'Knife');
  await expect(again.locator('.grid-cols-2').first()).toHaveText(/100\/100.*83\/100/);
  expect(errors).toEqual([]);
});

test('learning together: marks of a friend on the map, hidden answers, one verdict on equal scores @phone', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const id = `${info.project.name}${info.retry}${Date.now().toString(36)}`.replace(/\W/g, ''), a = `c_${id}`.slice(0, 20), b = `d_${id}`.slice(0, 20);
  const one = await browser.newContext(info.project.use), two = await browser.newContext(info.project.use), A = await one.newPage(), B = await two.newPage(), errors: string[] = [];
  for (const p of [A, B]) p.setDefaultTimeout(12_000);
  for (const p of [A, B]) p.on('pageerror', (e) => errors.push(e.message));
  await Promise.all(([[A, a, 'Aysel'], [B, b, 'Babek']] as const).map(async ([p, handle, name]) => {
    await p.goto(`${site}/`); await language(p, 'en');
    await p.evaluate(() => { location.hash = '#/new'; });
    if (p === A) {
      await p.getByLabel('Subject', { exact: true }).fill('Cooking');
      await p.getByLabel('Paste the answer here').fill('- Knife\n- Heat\n- Salt');
      await p.getByRole('button', { name: 'Create the map', exact: true }).click();
      await expect(skill(p, 'Knife')).toBeVisible();
    }
    await signIn(p, handle);
    await p.goto(`${site}/#/friends`);
    await p.getByLabel('Your name').fill(name); await p.getByLabel('User name').fill(handle);
    await p.getByRole('button', { name: 'Save' }).click();
    await expect(p.getByText(`@${handle}`)).toBeVisible();
  }));
  await A.getByLabel('Your friend’s user name').fill(b);
  await A.getByRole('button', { name: 'Send a request' }).click();
  await expect(A.getByText('Request sent')).toBeVisible();
  await B.reload(); await B.getByRole('button', { name: 'Accept' }).click();
  await expect(B.getByText('Not yet today')).toBeVisible();

  // Aysel shares the map and sends it. Until Babek joins she is alone.
  await A.reload(); await expect(A.getByRole('link', { name: 'Babek', exact: true })).toBeVisible();
  await A.evaluate(() => { location.hash = '#/map'; });
  await A.getByRole('button', { name: 'Share this map', exact: true }).click();
  await A.getByRole('dialog').getByRole('button', { name: 'Learn together' }).click();
  await expect(A.getByRole('dialog')).toContainText('Nobody has joined yet.');
  await A.getByRole('dialog').getByRole('button', { name: 'Send a map', exact: true }).click();
  await expect(A.getByText('Sent to Babek')).toBeVisible();
  await A.getByRole('button', { name: 'Close' }).click();
  await A.evaluate(() => { location.hash = '#/path'; });
  let box = await practise(A, 'Knife');
  await box.getByRole('textbox').last().fill('Pinch it, because it is steadier.');
  await box.getByRole('button', { name: /With the site’s own AI$/ }).click();
  await expect(box.getByText('No points lost.')).toBeVisible();
  await box.getByRole('button', { name: 'Close' }).click();
  await A.locator('[data-panel]').getByRole('button', { name: /^I finished this/ }).click();

  await B.reload();
  await B.getByRole('button', { name: 'Learn together' }).click();
  await expect(skill(B, 'Knife')).toBeVisible();
  await expect(async () => { await B.reload(); await expect(B.locator('.node[aria-label*="Finished by friends: Aysel"] .pal')).toHaveCount(1, { timeout: 12_000 }); }).toPass({ timeout: 60_000 });
  await expect(B.locator('.node .pal text')).toHaveText('A');
  if (process.env.SHOT) await B.screenshot({ path: `${process.env.SHOT}/mates-${info.project.name}.png` });
  await B.evaluate(() => { location.hash = '#/path'; });
  await expect(B.locator('.stop .pal-tag')).toHaveText('A');

  // The answer of the friend is there, but not shown. The same score starts one comparison, and both read the same verdict.
  box = await practise(B, 'Knife');
  const rows = box.locator('ol > li').filter({ hasText: '/100' });
  await expect(rows).toHaveText([/#1.*Aysel.*100\/100/]);
  await expect(box.locator('textarea')).toHaveCount(1);
  await box.getByRole('textbox').last().fill('Pinch it, because of the condition of the blade.');
  await box.getByRole('button', { name: /With the site’s own AI$/ }).click();
  await expect(rows).toHaveText([/#1.*Me.*100\/100/, /#2.*Aysel.*100\/100.*your answer is better\.Only the better answer names the condition\./], { timeout: 20_000 });
  await box.getByRole('button', { name: 'Show the answer: Aysel' }).click(); await box.getByRole('button', { name: 'Show the answer: Me' }).click();
  await expect(box.locator('textarea')).toHaveCount(3);
  expect(await box.locator('textarea').evaluateAll((l) => l.map((x) => (x as HTMLTextAreaElement).value))).toEqual(['Pinch it, because of the condition of the blade.', 'Pinch it, because it is steadier.', 'Pinch it, because of the condition of the blade.']);
  if (process.env.SHOT) await box.screenshot({ path: `${process.env.SHOT}/rank-${info.project.name}.png` });
  await A.reload();
  box = await practise(A, 'Knife');
  await expect(box.locator('ol > li').filter({ hasText: '/100' })).toHaveText([/#1.*Babek.*100\/100.*Babek gave the better answer\.Only the better answer names the condition\./, /#2.*Me/], { timeout: 20_000 });
  await box.getByRole('button', { name: 'Close' }).click();

  // Whoever stops is gone from the other one's map.
  await B.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await B.evaluate(() => { location.hash = '#/map'; });
  await B.getByRole('button', { name: 'Share this map', exact: true }).click();
  await B.getByRole('dialog').getByRole('button', { name: 'Stop sharing' }).click();
  await expect(B.getByRole('dialog').getByRole('button', { name: 'Learn together' })).toBeVisible();
  await A.reload();
  box = await practise(A, 'Knife');
  await expect(box.getByText('My best result')).toBeVisible();
  await expect(box.getByText('Ranking')).toHaveCount(0);
  expect(errors).toEqual([]);
  await one.close(); await two.close();
});

test('a map travels in a link, without an account @phone', async ({ page, browser }) => {
  const errors = await start(page);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  await page.getByRole('button', { name: 'Share this map' }).click();
  await expect(page.getByRole('button', { name: 'Copy the link' })).toBeEnabled();
  const link = await page.locator('[data-link]').getAttribute('data-link');
  const other = await (await browser.newContext()).newPage();
  await other.goto(link!); await language(other, 'en');
  await expect(other.getByRole('heading', { name: 'Guitar' })).toBeVisible();
  await other.getByRole('button', { name: 'Add to my maps' }).click();
  await expect(skill(other, 'Guitar')).toBeVisible();
  await other.goto(`${link!.split('#')[0]}#/share/broken`);
  await expect(other.getByRole('alert')).toContainText('incomplete or damaged');
  expect(errors).toEqual([]);
});

test('the side menu stays whole when the browser is zoomed in, and gives way when there is no room', async ({ page, isMobile }) => {
  test.skip(isMobile);
  await start(page);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  for (const [width, height] of [[1280, 640], [960, 470]] as const) {
    await page.setViewportSize({ width, height });
    const menu = page.locator('aside').first();
    expect(await menu.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
    await expect(menu.getByTestId('language')).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize({ width: 768, height: 380 });
  await page.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'More' })).toBeInViewport({ ratio: 1 });
});

test('a step is kept even when the page is reloaded right after it @phone', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Guitar', exact: true }).click();
  await expect(page.locator('[data-id]').first()).toBeVisible();
  await page.goto('/#/path');
  await page.locator('.stop').first().click();
  await page.getByRole('button', { name: 'Started', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('link', { name: /^Level 1, .*1-day streak/ }).locator('visible=true')).toBeVisible();
});

test('a map follows the language of the site once it is translated, and keeps the old one', async ({ page }) => {
  const errors = await start(page);
  await ownAi(page);
  await page.getByLabel('Subject').fill('Chess');
  await page.getByRole('button', { name: 'Create my map' }).click();
  await expect(skill(page, 'Tactics')).toBeVisible();
  await language(page, 'tr');
  // A few texts by prompt first: what the chat left out can still be translated by the site.
  await page.getByRole('button', { name: 'Çevir: Türkçe: AI prompt’u ile' }).click();
  const box = page.getByRole('dialog');
  await expect(box).toContainText('Çevrilecek');
  await box.locator('textarea').fill('1. Birinci metin buraya geldi\n2. İkinci metin de burada');
  await expect(box.getByRole('status')).toContainText('metinden 2 çeviri bulundu');
  await box.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await expect(box).toHaveCount(0);
  await page.getByRole('button', { name: 'Çevir: Türkçe: Sitenin kendi AI’ı ile' }).click();
  await expect(skill(page, 'Tactics-tr')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Çevir: Türkçe/ })).toHaveCount(0);
  await language(page, 'en');
  await expect(skill(page, 'Tactics')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Translate/ })).toBeHidden();
  expect(errors).toEqual([]);
});
