import { describe, expect, it } from 'vitest';
import { fromLibrary, LIBRARY } from '../src/data/library.ts';
import { badges } from '../src/domain/game.ts';
import { inLang, missing, withTexts, writeIn } from '../src/domain/languages.ts';
import { cardOf, readCard, webAddress } from '../src/domain/profile.ts';
import { activeDays, dayKey, lastDays, streakOf, together } from '../src/domain/streak.ts';
import { createMap, tx } from '../src/domain/tree.ts';
import type { ActivityEvent } from '../src/domain/types.ts';
import { adopt, bare, mapFile, mapLink, readLink, readMap } from '../src/lib/share.ts';
import { useStore } from '../src/store/store.ts';

const at = (key: string, h = 12) => { const [y, m, d] = key.split('-').map(Number); return new Date(y!, m! - 1, d!, h).getTime(); };
let n = 0;
const ev = (day: string, kind: ActivityEvent['kind'] = 'learn', more: Partial<ActivityEvent> = {}): ActivityEvent => ({ id: `e${n++}`, at: at(day), kind, mapId: 'm', nodeId: 'x', xp: 0, ...more });
const small = () => createMap({ title: 'Şahmat', levels: ['Əsas'], lang: 'az', source: 'user', goal: 'gizli', known: 'gizli2' }, [{ title: 'Açılışlar', summary: 'İlk gedişlər', children: [{ title: 'İtalyan' }, { title: 'İspan', after: ['İtalyan'] }] }, { title: 'Taktika' }]);

describe('daily streak', () => {
  const now = at('2026-03-31');
  it('counts days in a row, keeps yesterday until today is over, and survives the change to summer time', () => {
    const days = new Set(['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30']);
    expect(streakOf(days, now)).toEqual({ current: 4, best: 4, today: false });
    expect(streakOf(new Set([...days, '2026-03-31']), now)).toEqual({ current: 5, best: 5, today: true });
    expect(streakOf(days, at('2026-04-01'))).toEqual({ current: 0, best: 4, today: false });
    expect(lastDays(3, at('2026-03-01', 1))).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
  });
  it('any small step counts; what was taken back or known before does not', () => {
    const wrong = ev('2026-03-02', 'practice', { xp: 15 });
    const days = activeDays([ev('2026-03-01'), wrong, ev('2026-03-02', 'practice', { xp: -15, undoes: wrong.id }), ev('2026-03-03', 'complete', { xp: 2 }), ev('2026-03-04', 'create'), ev('2026-03-05', 'reopen', { xp: -20 }), ev('2026-03-06', 'review', { xp: 8 })]);
    expect([...days]).toEqual(['2026-03-01', '2026-03-06']);
  });
  it('shared days are the ones both have', () => expect([...together(new Set(['a', 'b', 'c']), new Set(['b', 'c', 'd']))]).toEqual(['b', 'c']));
  it('undoing a step in the app takes the day back', () => {
    const map = small(), leaf = Object.values(map.nodes).find((x) => x.title === 'Taktika')!;
    const s = useStore.getState();
    s.replaceData({ maps: {}, progress: {}, events: [], chests: {} }); s.addMap(map);
    s.learn(map.id, leaf.id, 25);
    expect(activeDays(useStore.getState().events).size).toBe(1);
    s.undo();
    expect(activeDays(useStore.getState().events).size).toBe(0);
    s.learn(map.id, leaf.id, 50); s.learn(map.id, leaf.id, 25);
    expect(useStore.getState().events.filter((e) => e.kind === 'learn' && !e.undoes)).toHaveLength(2);
  });
});

it('badges grow step by step and name the next goal', () => {
  const map = small(), done = { learned: 100, reviews: 0, evidence: [], completedAt: 1 };
  const all = Object.fromEntries(Object.keys(map.nodes).map((id) => [id, done]));
  const get = (p: Parameters<typeof badges>[1]) => Object.fromEntries(badges([map], p, [], 0).map((b) => [b.id, b]));
  expect(get({ [map.id]: all })).toMatchObject({ skills: { have: 5, tier: 1, goal: 10 }, branches: { have: 1, tier: 1 }, maps: { have: 1, tier: 1 }, streak: { tier: 0, goal: 3 } });
  expect(get({ [map.id]: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { ...v, known: true }])) })).toMatchObject({ skills: { have: 0 }, branches: { have: 0 }, maps: { have: 0 } });
});

describe('languages of a map', () => {
  it('adds a language without touching the old one, and knows what is still missing', () => {
    const map = small();
    expect(missing(map, 'az')).toEqual([]);
    expect(missing(map, 'en')).toEqual(expect.arrayContaining(['Şahmat', 'Açılışlar', 'İlk gedişlər', 'İspan', 'Əsas']));
    const next = withTexts(map, 'en', new Map([['Şahmat', 'Chess'], ['Taktika', 'Tactics']]));
    expect(next.title).toEqual({ az: 'Şahmat', en: 'Chess' });
    expect(tx(next.title, 'tr')).toBe('Chess');
    expect(missing(next, 'en')).not.toContain('Taktika');
    expect(map.title).toBe('Şahmat');
    expect(writeIn(map, 'en')).toBe('az'); expect(writeIn(next, 'en')).toBe('en');
    expect(inLang(map, 'az', 'a')).toBe('a'); expect(inLang(map, 'en', 'a')).toEqual({ en: 'a' });
    expect(readMap(mapFile(next))?.title).toEqual({ az: 'Şahmat', en: 'Chess' });
  });
  it('ready-made maps already have all three', () => { const m = fromLibrary(LIBRARY[0]!.id, 'az', {}); for (const l of ['az', 'en', 'tr'] as const) expect(missing(m, l)).toEqual([]); });
});

describe('sharing a map', () => {
  it('a link carries the road but nothing about its owner', async () => {
    const map = { ...small(), due: '2027-01-01', openLevel: 0 }, link = await mapLink(map, 'https://x.test/'), got = (await readLink(link.split('/share/')[1]!))!;
    const names = Object.values(got.nodes).map((x) => x.title);
    expect(names).toEqual(['Şahmat', 'Açılışlar', 'Taktika', 'İtalyan', 'İspan']);
    const spanish = Object.values(got.nodes).find((x) => x.title === 'İspan')!;
    expect(spanish.prereqs.map((p) => got.nodes[p]!.title)).toEqual(['İtalyan']);
    expect(got.nodes[spanish.parentId!]!.title).toBe('Açılışlar');
    expect(JSON.stringify(got) + mapFile(map)).not.toMatch(/gizli|2027-01-01/);
    expect(bare(map).goal).toBeUndefined();
    expect(adopt(got).id).not.toBe(adopt(got).id);
  });
  it('a big ready-made map still fits and opens', async () => {
    for (const e of LIBRARY) { const m = fromLibrary(e.id, 'az', {}), link = await mapLink(m, ''); expect(link.length).toBeLessThan(20_000); expect(Object.keys((await readLink(link.slice(8)))!.nodes)).toHaveLength(Object.keys(m.nodes).length); }
  });
  it('broken, foreign and looping links open nothing', async () => {
    const pack = async (v: unknown) => { const s = new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream('deflate-raw')); return Buffer.from(await new Response(s).arrayBuffer()).toString('base64url'); };
    const good = [1, 'T', 'az', 'general', ['L'], 'user', [[-1, 'T', 0, 0, 1, 1, [], 0], [0, 'A', 0, 0, 1, 1, [], 0]]] as unknown[];
    expect(await readLink(await pack(good))).toBeDefined();
    expect(await readLink(await pack([...good.slice(0, 6), [[-1, 'T', 0, 0, 1, 1, [], 0], [2, 'A', 0, 0, 1, 1, [], 0], [1, 'B', 0, 0, 1, 1, [], 0]]]))).toBeUndefined();
    for (const bad of ['', 'xyz', '%%%', await pack({}), await pack([2]), await pack('a'.repeat(4_000_000))]) expect(await readLink(bad)).toBeUndefined();
  });
});

describe('profile card', () => {
  it('shows skills and links, hides notes, evidence, goals and hidden maps', () => {
    const map = small(), other = small(), node = Object.values(map.nodes).find((x) => x.title === 'Taktika')!;
    const p = { learned: 100, reviews: 0, completedAt: Date.now(), note: 'sirr', evidence: [{ id: 'v', kind: 'link' as const, text: 'sirr2', at: 1 }] };
    const d = { maps: { [map.id]: map, [other.id]: { ...other, title: 'Tibb' } }, progress: { [map.id]: { [node.id]: p }, [other.id]: {} }, events: [ev(dayKey(Date.now()), 'complete', { mapId: map.id, nodeId: node.id, xp: 20 })], chests: {}, profile: { name: 'Aysel', bio: '', links: { cv: 'https://a.test/cv' }, hide: [other.id], updatedAt: 1 } };
    const card = cardOf(d);
    expect(card).toMatchObject({ name: 'Aysel', done: 1, xp: 20, skills: [{ title: 'Taktika', crowns: 2 }], maps: [{ title: 'Şahmat', done: 1, total: 4 }], recent: [{ title: 'Taktika', kind: 'complete' }] });
    expect(JSON.stringify(card)).not.toMatch(/sirr|gizli|Tibb/);
    expect(cardOf(d, false).maps).toHaveLength(2);
    expect(readCard(JSON.parse(JSON.stringify(card)))).toEqual(card);
  });
  it('takes only real web addresses, from oneself and from others', () => {
    expect(webAddress('linkedin.com/in/aysel')).toBe('https://linkedin.com/in/aysel');
    expect(webAddress('http://a.az:8080/x')).toBe('http://a.az:8080/x');
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt://a.com/%0aalert(1)', 'data:text/html,x', 'a b.com', 'salam', '', 'https://user:pw@a.com']) expect(webAddress(bad)).toBeUndefined();
    expect(readCard({ v: 1, xp: -5, best: 1, done: 0, links: { cv: 'javascript:alert(1)', github: 'https://github.com/a' }, days: 'x' })).toMatchObject({ xp: 0, links: { cv: undefined, github: 'https://github.com/a' }, days: [] });
    expect(readCard({ v: 9 })).toBeUndefined();
  });
});
