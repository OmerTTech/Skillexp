import { readFileSync } from 'node:fs';
import { chatPrompt } from '../src/domain/chat-prompt.ts';
import { describe, expect, it } from 'vitest';
import { fromLibrary, LIBRARY } from '../src/data/library.ts';
import { htmlElements } from '../src/data/html-elements.ts';
import { badges, completionXp, levelOf, levelStart, totalXp, xpByDay } from '../src/domain/game.ts';
import { bounds, layout, PATTERNS, type LNode } from '../src/domain/layout.ts';
import { parseOutline, readHead } from '../src/domain/outline.ts';
import { buildPath, learningOrder } from '../src/domain/path.ts';
import { comingUp, towards, confidenceOf, crownsOf, emptyProgress, evaluate, nextSteps, remainingHours } from '../src/domain/progress.ts';
import { ancestorsOf, childrenOf, createMap, createsCycle, descendantsOf, graft, LEVEL_SETS, normalize, parseLevels, prune, tx, type Proposal } from '../src/domain/tree.ts';
import type { MapProgress, NodeProgress, SkillMap } from '../src/domain/types.ts';

const base = { title: 'T', levels: LEVEL_SETS.general, lang: 'en', source: 'user' } as const;
const find = (m: SkillMap, title: string) => {
  const n = Object.values(m.nodes).find((x) => tx(x.title, 'en') === title);
  if (!n) throw new Error(`no node ${title}`);
  return n;
};
const done = (extra: Partial<NodeProgress> = {}): NodeProgress => ({ ...emptyProgress(), completedAt: Date.now(), ...extra });
const small = () => createMap(base, [
  { title: 'A', tier: 'core', children: [{ title: 'A1', tier: 'core' }, { title: 'A2', tier: 'core', after: ['A1'] }, { title: 'A3', tier: 'optional' }] },
  { title: 'B', tier: 'core', after: ['A'], children: [{ title: 'B1' }] },
  { title: 'Later', tier: 'core', level: 1 },
]);

describe('taxonomy', () => {
  it('walks ancestors and descendants of a deeply nested skill', () => {
    let m = createMap(base, []);
    let at = m.rootId;
    for (let i = 0; i < 60; i++) { const r = graft(m, at, [{ title: `L${i}` }], 'user'); m = r.map; at = r.added[0]!; }
    expect(ancestorsOf(m, at)).toHaveLength(60);
    expect(descendantsOf(m, m.rootId)).toHaveLength(60);
  });
  it('hangs new skills under one that exists, and leaves the old ones as they are', () => {
    const m = small(), a = find(m, 'A'), before = structuredClone(m.nodes);
    const r = graft(m, m.rootId, [{ title: 'a', level: 3, summary: 'other', children: [{ title: 'A1', children: [{ title: 'Deep' }] }, { title: 'Fresh', after: ['A1'] }] }], 'ai');
    expect(r.added).toHaveLength(2);
    for (const [id, n] of Object.entries(before)) expect(r.map.nodes[id]).toEqual(n);
    expect(find(r.map, 'Deep').parentId).toBe(find(m, 'A1').id);
    expect(find(r.map, 'Fresh')).toMatchObject({ parentId: a.id, prereqs: [find(m, 'A1').id] });
  });
  it('drops duplicates of siblings, ancestors and earlier proposals', () => {
    const m = small();
    const r = graft(m, find(m, 'A').id, [{ title: ' a1 ' }, { title: 'A' }, { title: 'New' }, { title: 'new!' }, { title: '  ' }], 'ai');
    expect(r.added).toHaveLength(1);
    expect(r.skipped.map((s) => s.reason)).toEqual(['duplicate', 'duplicate', 'duplicate', 'empty']);
  });
  it('treats accents and case as the same title but keeps C, C++ and C# apart', () => {
    expect(normalize('Yerleşim')).toBe(normalize('YERLESIM'));
    expect(new Set(['C', 'C++', 'C#'].map(normalize)).size).toBe(3);
  });
  it('refuses circular prerequisites', () => {
    const m = small();
    expect(createsCycle(m, find(m, 'A1').id, find(m, 'A2').id)).toBe(true);
    expect(createsCycle(m, find(m, 'A1').id, find(m, 'A').id)).toBe(true);
    const r = graft(m, m.rootId, [{ title: 'X', after: ['Y'] }, { title: 'Y', after: ['X'] }], 'ai');
    expect(find(r.map, 'X').prereqs.length + find(r.map, 'Y').prereqs.length).toBe(1);
  });
  it('clamps levels and hours from untrusted input and raises the version', () => {
    const m = small();
    const r = graft(m, m.rootId, [{ title: 'Z', level: 99, hours: [-5, 1e9] }], 'ai');
    expect(find(r.map, 'Z')).toMatchObject({ level: 3, hours: [0.5, 800], source: 'ai' });
    expect(r.map.version).toBe(m.version + 1);
    expect(m.nodes[r.added[0]!]).toBeUndefined();
  });
  it('removes a branch together with the prerequisites pointing at it, never the root', () => {
    const m = small();
    const p = prune(m, [find(m, 'A').id]);
    expect(find(p, 'B').prereqs).toEqual([]);
    expect(Object.keys(p.nodes)).toHaveLength(4);
    expect(prune(m, [m.rootId])).toBe(m);
  });
  it('reads custom levels', () => {
    expect(parseLevels('A1, A2,A2 ,B1')).toEqual(['A1', 'A2', 'B1']);
    expect(parseLevels(' ')).toBe(LEVEL_SETS.general);
  });
});

describe('library', () => {
  it.each(LIBRARY.map((e) => e.id))('%s is complete in three languages with every prerequisite resolved', (id) => {
    const m = fromLibrary(id, 'tr');
    const wanted = LIBRARY.find((e) => e.id === id)!.source.split('\n').flatMap((l) => l.match(/ < (.+)$/)?.[1]?.split(' + ') ?? []).length;
    const nodes = Object.values(m.nodes);
    expect(nodes.reduce((s, n) => s + n.prereqs.length, 0)).toBe(wanted);
    expect(nodes.length).toBeGreaterThan(30);
    for (const n of nodes) if (typeof n.title !== 'string') expect(Object.values(n.title).every(Boolean), JSON.stringify(n.title)).toBe(true);
    expect(new Set(nodes.map((n) => n.level)).size).toBe(m.levels.length);
  });
  it('lists the current HTML elements once each', () => {
    const all = htmlElements().flatMap((g) => g.children!.map((c) => c.title as string));
    expect(all.length).toBeGreaterThan(105);
    expect(new Set(all).size).toBe(all.length);
    for (const old of ['<font>', '<center>', '<marquee>', '<frame>']) expect(all).not.toContain(old);
    const m = fromLibrary('frontend', 'en');
    expect(descendantsOf(m, find(m, 'HTML elements').id)).toHaveLength(all.length + 11);
  });
});

describe('progress', () => {
  it('completes a parent without touching its children', () => {
    const m = small();
    const p: MapProgress = { [find(m, 'A').id]: done() };
    const ev = evaluate(m, p);
    expect(ev.nodes.get(find(m, 'A').id)).toMatchObject({ pct: 100, status: 'completed' });
    expect(ev.nodes.get(find(m, 'A1').id)).toMatchObject({ pct: 0, status: 'available' });
  });
  it('reaches 100 while optional children are untouched', () => {
    const m = small();
    const ev = evaluate(m, { [find(m, 'A1').id]: done(), [find(m, 'A2').id]: done() });
    expect(ev.nodes.get(find(m, 'A').id)!.pct).toBe(100);
    expect(ev.nodes.get(find(m, 'A3').id)!.pct).toBe(0);
  });
  it('weights core over recommended', () => {
    const m = createMap(base, [{ title: 'P', children: [{ title: 'c', tier: 'core' }, { title: 'r', tier: 'recommended' }] }]);
    expect(evaluate(m, { [find(m, 'c').id]: done() }).nodes.get(find(m, 'P').id)!.pct).toBe(75);
    expect(evaluate(m, { [find(m, 'r').id]: done() }).nodes.get(find(m, 'P').id)!.pct).toBe(25);
  });
  it('locks by prerequisite and names it, including for children', () => {
    const m = small();
    const ev = evaluate(m, {});
    expect(ev.nodes.get(find(m, 'B1').id)).toMatchObject({ status: 'locked', missing: [find(m, 'A').id] });
    const open = evaluate(m, { [find(m, 'A1').id]: done(), [find(m, 'A2').id]: done() });
    expect(open.nodes.get(find(m, 'B1').id)!.status).toBe('available');
  });
  it('opens the next level at 70 percent or by hand', () => {
    const m = small();
    const later = find(m, 'Later').id;
    expect(evaluate(m, {}).nodes.get(later)).toMatchObject({ status: 'locked', waitsLevel: 1 });
    expect(evaluate({ ...m, openLevel: 1 }, {}).nodes.get(later)!.status).toBe('available');
    const p = Object.fromEntries(['A1', 'A2', 'B1'].map((t) => [find(m, t).id, done()]));
    expect(evaluate(m, p).unlocked).toBeGreaterThanOrEqual(1);
  });
  it('offers a review after a week, without lowering progress', () => {
    const m = small();
    const id = find(m, 'A1').id;
    const p = { [id]: done({ completedAt: Date.now() - 8 * 86_400_000 }) };
    expect(evaluate(m, p).nodes.get(id)).toMatchObject({ status: 'review', pct: 100 });
    expect(evaluate(m, { [id]: { ...p[id]!, reviews: 1, reviewedAt: Date.now() } }).nodes.get(id)!.status).toBe('completed');
  });
  it('keeps evidence confidence apart from progress', () => {
    expect(confidenceOf(done())).toBe(0);
    expect(crownsOf(done())).toBe(1);
    const proven = done({ practicedAt: 1, evidence: [{ id: 'e', kind: 'project', text: 'x', at: 1 }] });
    expect(confidenceOf(proven)).toBe(65);
    expect(crownsOf(proven)).toBe(3);
  });
  it('suggests open work first and never locked skills', () => {
    const m = small();
    const a3 = find(m, 'A3').id;
    const steps = nextSteps(m, evaluate(m, { [a3]: { ...emptyProgress(), learned: 50, startedAt: 1 } }));
    expect(steps.map((s) => s.title)).toEqual(['A3', 'A1']);
  });
  it('shrinks the remaining range as skills are finished', () => {
    const m = small();
    const all = remainingHours(m, evaluate(m, {}));
    const p = { [find(m, 'A').id]: done() };
    expect(remainingHours(m, evaluate(m, p))[1]).toBeLessThan(all[1]);
  });
});

describe('path', () => {
  it('puts prerequisites before what needs them', () => {
    const m = fromLibrary('frontend', 'en');
    const order = learningOrder(childrenOf(m, m.rootId)).map((n) => n.id);
    for (const id of order) for (const p of m.nodes[id]!.prereqs) expect(order.indexOf(p)).toBeLessThan(order.indexOf(id));
  });
  it('adds practice only when asked and hides optional skills', () => {
    const m = small();
    const plain = buildPath(m, m.rootId, { practice: false, optional: false, level: 3 }).flatMap((s) => s.stops);
    expect(plain.some((s) => s.kind === 'practice')).toBe(false);
    expect(plain.some((s) => s.nodeId === find(m, 'A3').id)).toBe(false);
    const full = buildPath(m, m.rootId, { practice: true, optional: true, level: 3 });
    expect(full[0]!.stops.map((s) => s.kind)).toEqual(['learn', 'learn', 'learn', 'practice', 'chest']);
  });
  it('works for a skill without branches and keeps ids unique', () => {
    const m = small();
    expect(buildPath(m, find(m, 'A1').id, { practice: true, optional: true, level: 3 })).toHaveLength(1);
    const big = fromLibrary('frontend', 'en');
    for (const n of [big.rootId, find(big, 'HTML').id, find(big, 'Inline text').id]) {
      const ids = buildPath(big, n, { practice: true, optional: true, level: 3 }).flatMap((s) => s.stops.map((x) => x.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('game', () => {
  it('computes levels from XP', () => {
    expect(levelOf(0)).toEqual({ level: 1, into: 0, span: 60 });
    expect(levelOf(60).level).toBe(2);
    for (let l = 1; l < 40; l++) expect(levelOf(levelStart(l)).level).toBe(l);
    expect(levelOf(-10).level).toBe(1);
  });
  it('sums XP so that an undo cancels out, and buckets it by day', () => {
    const e = (kind: 'complete' | 'reopen', xp: number, at = Date.now()) => ({ id: kind, at, kind, mapId: 'm', nodeId: 'n', xp });
    expect(totalXp([e('complete', 20), e('reopen', -20)])).toBe(0);
    const days = xpByDay([e('complete', 20), e('complete', 9, Date.now() - 40 * 86_400_000)], 14);
    expect(days).toHaveLength(14);
    expect(days.at(-1)).toMatchObject({ xp: 20, done: 1 });
  });
  it('gives no badge for skills that were already known', () => {
    const m = small();
    const id = find(m, 'A1').id;
    expect(badges([m], { [m.id]: { [id]: done({ known: true }) } }, [], 0)[0]!.have).toBe(0);
    expect(badges([m], { [m.id]: { [id]: done() } }, [], 0)[0]!.have).toBe(1);
    expect(completionXp(m, m.nodes[id]!)).toBeGreaterThan(0);
  });
});

it.each([
  ['one letter titles', '- C {1; 2-4}\n  - π {1; 2}', ['C', ['π']]],
  ['plain list with one letter', 'Dillər\n- C\n- Java', ['C', 'Java']],
  ['code fence and non-breaking spaces', '```\n- Ana {1; 2}\n\u00a0\u00a0- Alt {1; 2}\n```', ['Ana', ['Alt']]],
  ['level written as a word, comma decimals', '- Ana {Əsas; 0,5-1,5}\n  - Alt {Orta; 1-2 saat}', ['Ana', ['Alt']]],
  ['numbering with marks', '1. Ana {1; 2-4}\n   1.1 Alt {1; 1-2}', ['Ana', ['Alt']]],
] as const)('reads an answer with %s', (_, text, want) => {
  const flat = (l: Proposal[]): unknown[] => l.flatMap((n) => [n.title, ...(n.children?.length ? [flat(n.children)] : [])]);
  expect(flat(parseOutline(text))).toEqual(want);
});
describe('a long answer from a chat assistant', () => {
  const answer = readFileSync(new URL('./fixtures/long-answer.txt', import.meta.url), 'utf8'), lines = answer.split('\n').filter((l) => l.trim());
  const count = (l: Proposal[]): number => l.reduce((n, p) => n + 1 + count(p.children ?? []), 0);
  it.each([
    ['as it is', answer], ['without marks', answer.replace(/ \{[^}]*\}/g, '')], ['without dashes and marks', answer.replace(/^( *)- /gm, '$1').replace(/ \{[^}]*\}/g, '')],
    ['with Windows line ends', answer.replace(/\n/g, '\r\n')], ['with talk around it', `Əlbəttə!\n\n\`\`\`\n${answer}\`\`\`\nUğurlar!`],
  ])('keeps every skill %s', (_, text) => {
    const o = parseOutline(text);
    expect(o).toHaveLength(8);
    expect(count(o)).toBe(lines.length);
    expect(Object.keys(createMap({ title: 'x', levels: [], lang: 'az', source: 'user' }, o).nodes)).toHaveLength(lines.length + 1);
  });
  it('never fails, whatever is pasted', () => {
    const bits = ['-', ' ', '  ', '\n', '\n', 'x', 'π', ';', ':', '.', '...', '{1; 2}', '{;}', '{', '}', '•', '1.', '2.3 ', 'Week 1', 'Mövzu 2', '**', '|', 'Koşi', '\t', '```', '—', '0', '@', '\u00a0'];
    let seed = 7; const next = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let i = 0; i < 4000; i++) {
      const text = Array.from({ length: 1 + next(24) }, () => bits[next(bits.length)]).join('');
      expect(() => createMap({ title: 'x', levels: [], lang: 'az', source: 'user' }, parseOutline(text)), JSON.stringify(text)).not.toThrow();
    }
  });
});
/** Radius of a bubble on screen with its ring, not only of its face. */
const DRAWN = 45;
describe('layout', () => {
  const toTree = (m: SkillMap, id: string): LNode => ({ id, optional: m.nodes[id]!.tier === 'optional', kids: childrenOf(m, id).map((c) => toTree(m, c.id)) });
  const cases = LIBRARY.flatMap((e) => PATTERNS.map((p) => [e.id, p] as const));
  it.each(cases)('%s in %s places every skill without overlap', (id, pattern) => {
    const m = fromLibrary(id, 'en');
    const l = layout(toTree(m, m.rootId), pattern);
    expect(l.size).toBe(Object.keys(m.nodes).length);
    const all = [...l.values()];
    for (const p of all) expect([p.x, p.y, p.s, p.sx, p.sy, p.cx, p.cy].every(Number.isFinite)).toBe(true);
    const top = all;
    let worst = Infinity;
    top.forEach((a, i) => top.slice(i + 1).forEach((b) => { worst = Math.min(worst, Math.hypot(a.x - b.x, a.y - b.y) / ((a.s + b.s) * DRAWN)); }));
    expect(worst).toBeGreaterThan(0.995);
  });
  it.each(cases)('%s in %s stays clear when any skill is the centre', (id, pattern) => {
    const m = fromLibrary(id, 'en');
    const bad: string[] = [];
    for (const n of Object.values(m.nodes)) {
      if (!childrenOf(m, n.id).length) continue;
      const top = [...layout(toTree(m, n.id), pattern)];
      top.forEach(([, a], i) => top.slice(i + 1).forEach(([, b]) => { const r = Math.hypot(a.x - b.x, a.y - b.y) / ((a.s + b.s) * DRAWN); if (r < 0.995) bad.push(`${String(n.title)} ${r.toFixed(2)}`); }));
    }
    expect([...new Set(bad)].slice(0, 5)).toEqual([]);
  });
  it.each(PATTERNS)('%s handles 0, 1 and 30 branches', (pattern) => {
    for (const n of [0, 1, 30]) {
      const kids = Array.from({ length: n }, (_, i) => ({ id: `k${i}`, optional: i % 3 === 0, kids: [{ id: `k${i}c`, optional: false, kids: [] }] }));
      const l = layout({ id: 'r', optional: false, kids }, pattern);
      expect(l.size).toBe(1 + n * 2);
      expect(Object.values(bounds(l)).every(Number.isFinite)).toBe(true);
    }
  });
  it('lays out ten thousand skills quickly', () => {
    let c = 0;
    const grow = (d: number): LNode => ({ id: `n${c++}`, optional: false, kids: d ? Array.from({ length: 10 }, () => grow(d - 1)) : [] });
    // The best of three: other programs on the computer must not decide the result.
    const best = Math.min(...[1, 2, 3].map(() => { const tree = grow(4), t = performance.now(); expect(layout(tree, 'radial').size).toBe(11_111); return performance.now() - t; }));
    expect(best).toBeLessThan(1500);
    // Three runs on a busy computer take longer than the usual five seconds; the limit above is what counts.
  }, 20_000);
});

describe('syllabus outline', () => {
  it('reads weeks with nested topics and ignores administration', () => {
    const p = parseOutline(`Course: Data Structures
Instructor: someone@uni.edu
Week 1: Arrays
 - Static arrays
 - Dynamic arrays
Week 2: Linked lists; stacks; queues
Grading: midterm 30%`);
    expect(p.map((x) => x.title)).toEqual(['Arrays', 'Linked lists, stacks, queues']);
    expect(p[0]!.children!.map((x) => x.title)).toEqual(['Static arrays', 'Dynamic arrays']);
    expect(p[1]!.children).toHaveLength(3);
  });
  it('reads numbering and Azerbaijani and Turkish headings', () => {
    const p = parseOutline('1. Giriş\n1.1 Tarix\n1.2 Metodlar\n2. Əsaslar\n2.1 Nəzəriyyə');
    expect(p.map((x) => x.children!.length)).toEqual([2, 1]);
    expect(parseOutline('Mövzu 1. Matrislər\nMövzu 2. Vektorlar').map((x) => x.title)).toEqual(['Matrislər', 'Vektorlar']);
    expect(parseOutline('3. Hafta: Türev\n4. Hafta: İntegral').map((x) => x.title)).toEqual(['Türev', 'İntegral']);
  });
  it('accepts a plain indented list and refuses prose', () => {
    expect(parseOutline('Akorlar\n  Em\n  Am\nRitim')[0]!.children).toHaveLength(2);
    expect(parseOutline('This is one long paragraph of text that says nothing about the structure of a course whatsoever, sadly.\nAnd another one.')).toEqual([]);
  });
});

describe('target date', () => {
  const now = new Date(2026, 11, 26, 23, 50);
  it('counts calendar days and spreads the hours over the weeks left', () => {
    expect(towards('2027-01-09', [10, 21], now)).toEqual({ days: 14, hours: [5, 11] });
    expect(towards('2026-12-26', [10, 21], now)).toEqual({ days: 0, hours: [10, 21] });
    expect(towards('2026-12-20', [10, 21], now)?.days).toBe(-6);
  });
  it('never asks for more hours a week than there are left in total, and needs a date', () => {
    expect(towards('2026-12-28', [3, 4], now)?.hours).toEqual([3, 4]);
    expect(towards(undefined, [3, 4], now)).toBeUndefined();
    expect(towards('', [3, 4], now)).toBeUndefined();
  });
});

describe('answers from a chat assistant', () => {
  it('reads the format its own prompt asks for', () => {
    for (const size of ['auto', 'short', 'expert'] as const) {
      const prompt = chatPrompt({ subject: 'X', goal: '', known: '', levels: ['A', 'B'], lang: 'en', size }), example = prompt.split('Example:\n')[1]!.split('\n\n')[0]!;
      expect(parseOutline(example)).toEqual([{ title: 'Main branch', level: 0, hours: [20, 40], tier: 'core', summary: 'One sentence about the branch', children: [
        { title: 'Group of skills', level: 0, hours: [8, 14], tier: 'core', summary: 'One sentence about the group', children: [
          { title: 'Skill', level: 0, hours: [2, 4], tier: 'core', summary: 'One sentence about the skill', objectives: ['A goal that can be checked'], practices: [{ title: 'Task', detail: 'what to do', criteria: ['first sign', 'second sign'] }], children: [] },
          { title: 'Next skill', level: 1, hours: [3, 5], tier: 'recommended', after: ['Skill'], summary: 'One sentence about the next skill', children: [] }] },
        { title: 'Another group', level: 1, hours: [9, 16], tier: 'optional', after: ['Group of skills'], summary: 'One sentence about the group', children: [] }] }]);
      expect(readHead(prompt.split('code block:\n')[1]!).levels).toEqual(['A', 'B']);
    }
  });
  it('joins an answer that came in several messages, with its order, goals and tasks', () => {
    const text = `Sure!\n\`\`\`\n@title: Şahmat\n@levels: Yeni | Klub | Usta\n- Debüt {1; 10-20; core}\n  > Açılışı qurur.\n  - Mərkəz {1; 2-3; core}\n    + e4 və d4 gedişini izah edir\n\`\`\`\nCONTINUE\n\`\`\`\n- Debüt {1; 10-20; core}\n  - İtaliya partiyası {2; 3-4; recommended; after: Mərkəz}\n    ! 10 partiya oyna: rəqib seç: canlı => 5 gediş əzbər | səhv yoxdur\n- Endşpil {3; 5-9; optional}\n\`\`\`\nDONE`;
    const list = parseOutline(text), head = readHead(text), map = createMap({ title: head.title!, levels: head.levels!, lang: 'az', source: 'ai' }, list);
    const by = (n: string) => Object.values(map.nodes).find((x) => x.title === n)!;
    expect(head).toEqual({ title: 'Şahmat', levels: ['Yeni', 'Klub', 'Usta'] });
    expect(Object.keys(map.nodes)).toHaveLength(5);
    expect(by('İtaliya partiyası')).toMatchObject({ parentId: by('Debüt').id, prereqs: [by('Mərkəz').id], level: 1, tier: 'recommended', practices: [{ title: '10 partiya oyna', detail: 'rəqib seç: canlı', criteria: ['5 gediş əzbər', 'səhv yoxdur'] }] });
    expect(by('Mərkəz').objectives).toEqual(['e4 və d4 gedişini izah edir']);
    expect(by('Debüt').summary).toBe('Açılışı qurur');
  });
  it('forgives a range or a name where the level number belongs, and knows how much is still missing', () => {
    const list = parseOutline('@plan: A 20 | B 30 | total 50\n- A {1-3; 9-20; core}\n  - One {level 2; 1-2; core}\n  - Two {Advanced; 1-2; optional}\n- B {2 – 4; 5; core}');
    expect(list.map((x) => [x.title, x.level, x.hours])).toEqual([['A', 0, [9, 20]], ['B', 1, [5, 5]]]);
    expect(list[0]!.children!.map((x) => [x.title, x.level, x.tier])).toEqual([['One', 1, 'core'], ['Two', 2, 'optional']]);
    const { plan } = readHead('@plan: A 20 | B 2 | total 22');
    expect(plan).toEqual([{ title: 'A', n: 20 }, { title: 'B', n: 2 }]);
    expect(readHead('@plan: A 20 | B 30 | ümumi 50').plan).toHaveLength(2);
  });
  it('asks for everything in one answer', () => {
    for (const size of ['auto', 'short', 'expert'] as const) expect(chatPrompt({ subject: 'X', goal: '', known: '', levels: [], lang: 'en', size })).not.toMatch(/continue|DONE/i);
  });
  it('has no upper limit: every one of 12,000 numbered skills arrives', () => {
    const lines: string[] = []; let n = 0;
    for (let a = 0; a < 60; a++) { lines.push(`- #${++n} Branch ${a} {1; 5-9; core}`); for (let b = 0; b < 199; b++) lines.push(`  - #${++n} Skill ${a} ${b} {2; 1-2; core${b ? `; after: Skill ${a} ${b - 1}` : ''}}`); }
    const map = createMap({ title: 'x', levels: [], lang: 'en', source: 'ai' }, parseOutline(['@plan: many 12000', '@branch: a 1 | b 2', ...lines].join('\n')));
    expect(Object.keys(map.nodes)).toHaveLength(12_001);
    expect(Object.values(map.nodes).filter((x) => x.prereqs.length)).toHaveLength(60 * 198);
    expect(Object.values(map.nodes).some((x) => String(x.title).includes('#'))).toBe(false);
  });
  it('reads a very large answer quickly', () => {
    const text = Array.from({ length: 20 }, (_, a) => [`- B${a} {1; 5-9; core}`, ...Array.from({ length: 40 }, (_, b) => `  - S${a}.${b}x {2; 1-2; core${b ? `; after: S${a}.${b - 1}x` : ''}}\n    > Text.\n    + Goal`)].join('\n')).join('\n'), t = performance.now();
    const map = createMap({ title: 'x', levels: [], lang: 'en', source: 'ai' }, parseOutline(text));
    expect(Object.keys(map.nodes)).toHaveLength(821);
    expect(performance.now() - t).toBeLessThan(4000);
  });
  it('ignores the talk around the answer and keeps skills that look like course administration', () => {
    const list = parseOutline('Sure! Here is your map:\n- it has two branches\n```\n- **Ölçme ve değerlendirme** {2; 3–5 saat}\n  - Sınav soruları; test {3}\n- Musical grades {1; 2}\n```\nWant more?\n- I can add details');
    expect(list.map((n) => [n.title, n.level, n.hours])).toEqual([['Ölçme ve değerlendirme', 1, [3, 5]], ['Musical grades', 0, [2, 2]]]);
    expect(list[0]!.children![0]).toMatchObject({ title: 'Sınav soruları; test', level: 2 });
    const map = createMap({ title: 'T', levels: ['A', 'B'], lang: 'tr', source: 'user' }, list);
    expect(Object.values(map.nodes).every((n) => n.level < 2)).toBe(true);
  });
});

describe('what opens next', () => {
  it('lists locked skills only, easier levels first, and none that are already open today', () => {
    const m = fromLibrary('frontend', 'en'), ev = evaluate(m, {}), later = comingUp(m, ev, 6), today = new Set(nextSteps(m, ev, 50).map((n) => n.id));
    expect(later).toHaveLength(6);
    for (const n of later) { expect(ev.nodes.get(n.id)!.status).toBe('locked'); expect(today.has(n.id)).toBe(false); }
    expect(later.map((n) => n.level)).toEqual(later.map((n) => n.level).sort((a, b) => a - b));
  });
});
