import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
let db: PGlite;
/** Runs statements the way Supabase does for a signed-in user, or for a visitor when no user is given. */
const as = async (user: string | null, sql: string) => {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${user ? 'authenticated' : 'anon'}; set local request.jwt.sub = '${user ?? ''}';`);
    const out = await db.exec(sql);
    await db.exec('commit');
    return out.at(-1)?.rows ?? [];
  } catch (e) { await db.exec('rollback'); throw e; }
};
const count = async (user: string, table: string) => ((await as(user, `select count(*)::int n from ${table}`))[0] as { n: number }).n;

beforeAll(async () => {
  db = new PGlite();
  // Only what Supabase provides by itself; the migration below runs unchanged.
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');`);
  for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  await as(A, `insert into saves (key, rev, data) values ('map:m', 1, '{"title":"Chess"}'), ('chests', 1, '{}')`);
});

it('protects every table with row level security', async () => {
  const open = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
  expect(open.rows).toEqual([]);
});
it('shows people only their own rows, and visitors nothing', async () => {
  expect(await count(A, 'saves')).toBe(2);
  expect(await count(B, 'saves')).toBe(0);
  await expect(as(null, 'select * from saves')).rejects.toThrow('permission denied');
  await expect(as(null, `insert into saves (user_id, key, rev) values ('${A}', 'x', 1)`)).rejects.toThrow('permission denied');
});
it('stops people from writing into, taking over or changing the rows of others', async () => {
  await expect(as(B, `insert into saves (user_id, key, rev, data) values ('${A}', 'map:x', 1, '{}')`)).rejects.toThrow('row-level security');
  await as(B, `update saves set data = '"stolen"', rev = rev + 1`);
  await expect(as(A, `update saves set user_id = '${B}', rev = rev + 1 where key = 'map:m'`)).rejects.toThrow('row-level security');
  await expect(as(B, 'delete from saves')).rejects.toThrow('permission denied');
  expect(await as(A, `select rev, data from saves where key = 'map:m'`)).toEqual([{ rev: 1, data: { title: 'Chess' } }]);
});
it('refuses a change that did not see the latest one, damaged rows and floods', async () => {
  expect(await as(A, `update saves set data = '{"title":"Go"}', rev = 2 where key = 'map:m' and rev = 1 returning key`)).toHaveLength(1);
  expect(await as(A, `update saves set data = '{"title":"Old"}', rev = 2 where key = 'map:m' and rev = 1 returning key`)).toHaveLength(0);
  await expect(as(A, `update saves set rev = 9 where key = 'map:m'`)).rejects.toThrow('stale revision');
  await expect(as(A, `insert into saves (key, rev) values ('map:m', 1)`)).rejects.toThrow('duplicate key');
  await expect(as(A, `insert into saves (key, rev, data) values ('big', 1, to_jsonb(repeat('x', 2000001)))`)).rejects.toThrow('check constraint');
  await expect(as(B, `insert into saves (key, rev) select 'k' || i, 1 from generate_series(1, 1001) i`)).rejects.toThrow('too many records');
  expect(await count(B, 'saves')).toBe(0);
});
it('lets people delete their own account and nobody else', async () => {
  await expect(as(null, 'select delete_account()')).rejects.toThrow('permission denied');
  await as(B, `insert into saves (key, rev, data) values ('chests', 1, '{}')`);
  await as(B, 'select delete_account()');
  expect((await db.query('select id from auth.users')).rows).toEqual([{ id: A }]);
  expect((await db.query('select distinct user_id from saves')).rows).toEqual([{ user_id: A }]);
});
