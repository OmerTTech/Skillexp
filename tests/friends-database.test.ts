import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';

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
