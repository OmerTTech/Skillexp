import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const id = (c: string) => `00000000-0000-0000-0000-00000000000${c}`, A = id('a'), B = id('b'), C = id('c'), N = id('d');
let db: PGlite;
const as = async (user: string | null, sql: string) => {
  await db.exec('begin');
  try { await db.exec(`set local role ${user ? 'authenticated' : 'anon'}; set local request.jwt.sub = '${user ?? ''}';`); const out = await db.exec(sql); await db.exec('commit'); return out.at(-1)?.rows ?? []; }
  catch (e) { await db.exec('rollback'); throw e; }
};
const fn = async (user: string | null, call: string) => (await as(user, `select ${call} as v`) as { v: unknown }[])[0]?.v;
interface Page { me: { handle: string } | null; people: { handle: string; name: string | null; state: string; card: unknown }[]; gifts: { id: string; mine: boolean; taken: boolean; title: unknown }[] }
const page = async (user: string) => await fn(user, 'friends_page()') as Page;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}'), ('${N}');`);
  for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  for (const [u, h] of [[A, 'aysel'], [B, 'babek'], [C, 'cavid']]) await fn(u!, `save_profile('${h}', '{"name":"${h!.toUpperCase()}","xp":5}', false)`);
});

it('nobody touches the tables directly, and visitors can call only the open profile', async () => {
  for (const t of ['profiles', 'friendships', 'gifts']) for (const u of [A, null]) for (const sql of [`select * from ${t}`, `delete from ${t}`]) await expect(as(u, sql)).rejects.toThrow(/permission denied/);
  for (const f of ['friends_page()', `ask_friend('aysel')`, `answer_friend('aysel', true)`, `open_gift('${A}')`, `close_gift('${A}', true)`, `save_profile('x', '{}', true)`]) await expect(fn(null, f)).rejects.toThrow(/permission denied/);
  for (const f of ['me()', `friends_with('${A}', '${B}')`]) await expect(fn(A, f)).rejects.toThrow(/permission denied/);
  expect(await fn(null, `see_profile('aysel')`)).toBeNull();
});
it('names are unique, and only a chosen name opens the service', async () => {
  await expect(fn(B, `save_profile('Aysel', '{}', false)`)).rejects.toThrow(/duplicate key/);
  await expect(fn(B, `save_profile('a b', '{}', false)`)).rejects.toThrow(/check constraint/);
  await expect(fn(N, `ask_friend('aysel')`)).rejects.toThrow('no_profile');
  expect((await page(N)).me).toBeNull();
});
it('a request shows who asks, but no card before it is accepted', async () => {
  await expect(fn(A, `ask_friend('yoxdur')`)).rejects.toThrow('nobody');
  await expect(fn(A, `ask_friend('aysel')`)).rejects.toThrow('yourself');
  expect(await fn(A, `ask_friend(' Babek ')`)).toBe('asked');
  expect(await fn(A, `ask_friend('babek')`)).toBe('asked');
  expect((await page(A)).people).toMatchObject([{ handle: 'babek', name: null, state: 'asked', card: null }]);
  expect((await page(B)).people).toMatchObject([{ handle: 'aysel', name: 'AYSEL', state: 'asks', card: null }]);
  // The one who asked cannot accept in the other's place, and a third person sees and changes nothing.
  await fn(A, `answer_friend('babek', true)`); await fn(C, `answer_friend('babek', true)`);
  expect(await fn(A, `see_profile('babek')`)).toBeNull();
  expect((await page(C)).people).toEqual([]);
  await expect(fn(A, `send_map('babek', '"M"', 1, '{}')`)).rejects.toThrow('not_friends');
});
it('friends see each other; asking back counts as yes; removing ends it for both', async () => {
  await fn(B, `answer_friend('aysel', true)`);
  expect((await page(A)).people).toMatchObject([{ state: 'friend', card: { name: 'BABEK' } }]);
  expect(await fn(B, `see_profile('aysel')`)).toMatchObject({ handle: 'aysel', card: { xp: 5 } });
  expect(await fn(C, `see_profile('aysel')`)).toBeNull();
  await fn(C, `ask_friend('aysel')`);
  expect(await fn(A, `ask_friend('cavid')`)).toBe('friend');
  await fn(A, `answer_friend('cavid', false)`);
  expect((await page(C)).people).toEqual([]);
});
it('a sent map reaches only that friend, and is emptied once taken', async () => {
  await fn(A, `send_map('babek', '{"az":"Şahmat"}', 4, '{"maps":1}')`);
  const [gift] = (await page(B)).gifts;
  expect(gift).toMatchObject({ mine: false, taken: false, title: { az: 'Şahmat' } });
  for (const u of [A, C]) { expect(await fn(u, `open_gift('${gift!.id}')`)).toBeNull(); await fn(u, `close_gift('${gift!.id}', true)`); }
  await fn(C, `close_gift('${gift!.id}', false)`);
  expect(await fn(B, `open_gift('${gift!.id}')`)).toEqual({ maps: 1 });
  await fn(B, `close_gift('${gift!.id}', true)`);
  expect((await page(B)).gifts).toEqual([]);
  expect((await page(A)).gifts).toMatchObject([{ mine: true, taken: true }]);
  expect((await db.query('select map from gifts')).rows).toEqual([{ map: null }]);
  for (let i = 0; i < 10; i++) await fn(A, `send_map('babek', '"M"', 1, '{}')`);
  await expect(fn(A, `send_map('babek', '"M"', 1, '{}')`)).rejects.toThrow('too_many');
});
it('an open profile is there for everyone, and an account takes everything of its own with it', async () => {
  await fn(A, `save_profile('aysel', '{"name":"A"}', true)`);
  expect(await fn(null, `see_profile('AYSEL')`)).toMatchObject({ handle: 'aysel' });
  await as(A, 'select delete_account()');
  expect(await fn(null, `see_profile('aysel')`)).toBeNull();
  expect(await page(B)).toMatchObject({ people: [], gifts: [] });
});

it('the site AI: sixty uses a day for each person, none without an account, and nobody reads the counter', async () => {
  const X = id('e'), Y = id('f');
  await db.exec(`insert into auth.users values ('${X}'), ('${Y}')`);
  await expect(fn(null, 'ai_take()')).rejects.toThrow();
  for (let i = 0; i < 60; i++) expect(await fn(X, 'ai_take()')).toBe(true);
  expect(await fn(X, 'ai_take()')).toBe(false);
  expect(await fn(Y, 'ai_take()')).toBe(true);
  await expect(as(X, 'select * from ai_uses')).rejects.toThrow(/permission denied/);
  await db.exec("update ai_uses set day = day - 1");
  expect(await fn(X, 'ai_take()')).toBe(true);
  await db.exec(`update ai_uses set uses = 1500 where user_id = '${X}' and day = (now() at time zone 'Asia/Baku')::date`);
  expect(await fn(Y, 'ai_take()')).toBe(false);
});

describe('learning one map together', () => {
  const X = id('1'), Y = id('2'), Z = id('3');
  const share = (u: string, start: boolean, o: { finished?: string[]; map?: object; at?: number; bests?: object[] } = {}, root = 'r1') =>
    fn(u, `share_together('${root}', ${start}, ${o.finished ? `'${JSON.stringify(o.finished)}'` : 'null'}, ${o.map ? `'${JSON.stringify(o.map)}'` : 'null'}, ${o.at ?? 0}, ${o.bests ? `'${JSON.stringify(o.bests)}'` : 'null'})`);
  const mates = async (u: string) => await fn(u, `together_with('r1')`) as { handle: string; finished: string[] }[];
  const bests = async (u: string) => await fn(u, `skill_bests('r1', 'n1')`) as { handle: string; score: number; answer: string; at: number; verdict: { wins: boolean; reason: string } | null }[];
  const best = (score: number, at: number, answer = 'x') => [{ node: 'n1', task: 't', score, at, answer }];
  beforeAll(async () => {
    await db.exec(`insert into auth.users values ('${X}'), ('${Y}'), ('${Z}')`);
    for (const [u, h] of [[X, 'xeyal'], [Y, 'yusif'], [Z, 'zehra']]) await fn(u!, `save_profile('${h}', '{"name":"${h}"}', true)`);
    await fn(X, `ask_friend('yusif')`); await fn(Y, `answer_friend('xeyal', true)`);
  });

  it('is closed to visitors, and the tables to everybody', async () => {
    for (const t of ['together', 'bests', 'verdicts']) for (const u of [X, null]) for (const sql of [`select * from ${t}`, `delete from ${t}`]) await expect(as(u, sql)).rejects.toThrow(/permission denied/);
    for (const f of ['my_together()', `together_with('r1')`, `skill_bests('r1', 'n1')`, `leave_together('r1')`, `together_map('r1', 'xeyal')`, `share_together('r1', true, null, null, 0, null)`]) await expect(fn(null, f)).rejects.toThrow(/permission denied/);
    await expect(fn(X, `shares_with('${X}', '${Y}', 'r1')`)).rejects.toThrow(/permission denied/);
  });
  it('shows nothing before both share the same map, and never anything to somebody who is not a friend', async () => {
    await expect(share(X, false, { finished: ['a'] })).rejects.toThrow('not_shared');
    await share(X, true, { finished: ['a', 'b'], map: { m: 1 }, at: 7, bests: best(80, 5, 'secret of X') });
    expect(await mates(Y)).toEqual([]); expect(await bests(Y)).toEqual([]); expect(await fn(Y, `together_map('r1', 'xeyal')`)).toBeNull();
    await share(Y, true, { finished: ['b'] }, 'other'); expect(await mates(Y)).toEqual([]);
    await share(Y, true, { finished: ['b'] }); await share(Z, true, { finished: ['c'] });
    expect(await mates(Y)).toMatchObject([{ handle: 'xeyal', finished: ['a', 'b'] }]); expect(await mates(X)).toMatchObject([{ handle: 'yusif' }]);
    expect(await bests(Y)).toMatchObject([{ handle: 'xeyal', score: 80, answer: 'secret of X' }]);
    expect(await fn(Y, `together_map('r1', 'xeyal')`)).toEqual({ m: 1 });
    // An open profile opens no maps.
    expect(await mates(Z)).toEqual([]); expect(await bests(Z)).toEqual([]); expect(await fn(Z, `together_map('r1', 'xeyal')`)).toBeNull();
  });
  it('sends only what is new, and refuses what does not fit', async () => {
    await share(X, false, { bests: best(90, 6, 'better') });
    expect(await fn(X, 'my_together()')).toEqual([{ root: 'r1', finished: ['a', 'b'], map_at: 7, bests: [{ node: 'n1', task: 't', score: 90, at: 6 }] }]);
    await expect(share(X, false, { bests: best(101, 6) })).rejects.toThrow(/check/);
    await expect(share(X, false, { bests: best(1, 6, 'x'.repeat(12_001)) })).rejects.toThrow(/check/);
  });
  it('one verdict for both, only for two equal answers that are still the best ones', async () => {
    const verdict = (u: string, them: string, mine: number, their: number, wins: boolean, why: string) => fn(u, `save_verdict('r1', 'n1', 't', '${them}', ${mine}, ${their}, ${wins}, '${why}')`);
    await share(X, false, { bests: best(100, 10) }); await share(Y, false, { bests: best(95, 20) });
    await expect(verdict(X, 'yusif', 10, 20, true, 'why')).rejects.toThrow('outdated');
    await share(Y, false, { bests: best(100, 21) });
    await expect(verdict(X, 'yusif', 10, 20, true, 'why')).rejects.toThrow('outdated');
    await expect(verdict(Z, 'xeyal', 1, 10, true, 'why')).rejects.toThrow('not_friends');
    await verdict(X, 'yusif', 10, 21, true, 'names the condition');
    await verdict(Y, 'xeyal', 21, 10, true, 'a later opinion');
    expect((await bests(X))[0]!.verdict).toMatchObject({ wins: true, reason: 'names the condition' });
    expect((await bests(Y))[0]!.verdict).toMatchObject({ wins: false, reason: 'names the condition' });
    // Lower or later ones change nothing, the earlier one of another device does.
    await share(Y, false, { bests: best(99, 5) }); await share(Y, false, { bests: best(100, 30) });
    expect((await bests(X))[0]).toMatchObject({ score: 100, at: 21, verdict: { wins: true } });
    await share(Y, false, { bests: best(100, 15) });
    expect((await bests(X))[0]!.verdict).toBeNull();
    await verdict(Y, 'xeyal', 15, 10, true, 'shorter');
    expect((await bests(X))[0]!.verdict).toMatchObject({ wins: false, reason: 'shorter' });
  });
  it('ends at once when one of them stops, or when they are no longer friends', async () => {
    await fn(X, `leave_together('r1')`);
    expect(await mates(Y)).toEqual([]); expect(await bests(Y)).toEqual([]); expect(await mates(X)).toEqual([]);
    await expect(share(X, false, { finished: [] })).rejects.toThrow('not_shared');
    await share(X, true, { finished: ['a'], bests: best(50, 40) });
    expect(await mates(Y)).toHaveLength(1);
    await fn(Y, `answer_friend('xeyal', false)`);
    expect(await mates(Y)).toEqual([]); expect(await bests(Y)).toEqual([]);
    await db.exec(`delete from auth.users where id = '${X}'`);
    expect((await db.query(`select count(*)::int as n from bests where user_id = '${X}'`)).rows).toEqual([{ n: 0 }]);
  });
});
