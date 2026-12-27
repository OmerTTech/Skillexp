import { PGlite } from '@electric-sql/pglite';
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
/** Stands in for Supabase: a sign-in page that believes any name, and the real migration in a real Postgres behind the few requests the app makes. */
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key, name text unique);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));

const spent = new Set<string>();
const passwords = new Map<string, string>();
const codes = new Map<string, { id: string; name: string; challenge: string }>();
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const sessionOf = (id: string, name: string) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated' })}.${b64('x')}`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `${id}|${name}`, user: { id, aud: 'authenticated', email: `${name}@example.test`, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
};
async function rows(sub: string, sql: string, values: unknown[]) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${sub ? 'authenticated' : 'anon'}; set local request.jwt.sub = '${sub.replace(/[^0-9a-f-]/g, '')}';`);
    return (await tx.query(sql, values)).rows;
  });
}
createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', async () => {
    const url = new URL(req.url!, 'http://127.0.0.1:4876'), q = url.searchParams;
    const send = (status: number, body?: unknown) => { res.writeHead(status, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, x-client-info, x-supabase-api-version', 'access-control-allow-methods': '*, PATCH, POST, GET', 'content-type': 'application/json' }); res.end(body === undefined ? undefined : JSON.stringify(body)); };
    try {
      if (req.method === 'OPTIONS') return send(204);
      const body = raw ? JSON.parse(raw) as Record<string, unknown> : {};
      if (url.pathname === '/auth/v1/settings') return send(200, { external: { google: true, email: true, github: true } });
      if (url.pathname === '/auth/v1/authorize') {
        const name = q.get('name');
        if (!name) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(`<form>${[...q].map(([k, v]) => `<input type="hidden" name="${k}" value="${v.replace(/"/g, '&quot;')}">`).join('')}<label>Name <input name="name"></label><button>Continue</button></form>`); }
        const { rows: [user] } = await db.query<{ id: string }>('insert into auth.users values ($1, $2) on conflict (name) do update set name = excluded.name returning id', [randomUUID(), name]), code = randomUUID();
        codes.set(code, { id: user!.id, name, challenge: q.get('code_challenge')! });
        const back = new URL(q.get('redirect_to')!); back.searchParams.set('code', code);
        res.writeHead(302, { location: back.href }); return res.end();
      }
      const guarded = url.pathname === '/auth/v1/signup' || url.pathname === '/auth/v1/otp' || (url.pathname === '/auth/v1/token' && q.get('grant_type') === 'password');
      if (guarded) {
        const answer = (body.gotrue_meta_security as { captcha_token?: string } | undefined)?.captcha_token ?? '';
        if (!answer.startsWith('person-') || spent.has(answer)) return send(400, { error_code: 'captcha_failed', msg: 'captcha protection: request disallowed' });
        spent.add(answer);
      }
      const mail = String(body.email ?? ''), person = mail.split('@')[0]!;
      const known = async (name: string) => (await db.query<{ id: string }>('select id from auth.users where name = $1', [name])).rows[0]?.id;
      if (url.pathname === '/auth/v1/signup') {
        if (await known(person)) return send(422, { error_code: 'user_already_exists', msg: 'User already registered' });
        const id = randomUUID(); await db.query('insert into auth.users values ($1, $2)', [id, person]); passwords.set(person, String(body.password));
        return send(200, sessionOf(id, person));
      }
      if (url.pathname === '/auth/v1/token' && q.get('grant_type') === 'password') {
        const id = await known(person);
        return id && passwords.get(person) === body.password ? send(200, sessionOf(id, person)) : send(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      }
      // The letter always holds 123456.
      if (url.pathname === '/auth/v1/otp') return mail.startsWith('stranger') ? send(400, { error_code: 'email_address_not_authorized', msg: 'not authorized' }) : send(200, {});
      if (url.pathname === '/auth/v1/verify') {
        const id = await known(person);
        return id && body.token === '123456' && body.type === 'email' ? send(200, sessionOf(id, person)) : send(403, { error_code: 'otp_expired', msg: 'wrong code' });
      }
      if (url.pathname === '/auth/v1/user' && req.method === 'PUT') {
        const id = (JSON.parse(Buffer.from(req.headers.authorization!.split('.')[1]!, 'base64url').toString()) as { sub: string }).sub;
        const { rows: [user] } = await db.query<{ name: string }>('select name from auth.users where id = $1', [id]);
        passwords.set(user!.name, String(body.password)); return send(200, sessionOf(id, user!.name).user);
      }
      if (url.pathname === '/auth/v1/token') {
        if (q.get('grant_type') === 'refresh_token') { const [id, name] = String(body.refresh_token).split('|'); return send(200, sessionOf(id!, name!)); }
        const c = codes.get(String(body.auth_code)); codes.delete(String(body.auth_code));
        if (!c || createHash('sha256').update(String(body.code_verifier)).digest('base64url') !== c.challenge) return send(400, { error_code: 'bad_code_verifier', msg: 'wrong code' });
        return send(200, sessionOf(c.id, c.name));
      }
      if (url.pathname === '/auth/v1/logout') return send(204);
      const token = req.headers.authorization?.split('.')[1];
      const { sub } = JSON.parse(Buffer.from(token ?? '', 'base64url').toString() || '{}') as { sub?: string };
      // The functions of the friends service, called the way PostgREST does it: by name, with named arguments.
      const call = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
      if (call && call !== 'delete_account') {
        const names = Object.keys(body), values = names.map((k) => (body[k] !== null && (typeof body[k] === 'object' || k === 'p_title') ? JSON.stringify(body[k]) : body[k]));
        const [row] = await rows(sub ?? '', `select ${call}(${names.map((k, i) => `${k.replace(/\W/g, '')} => $${i + 1}`).join(', ')}) as out`, values) as { out: unknown }[];
        return send(200, row?.out ?? null);
      }
      if (!sub) return send(401, {});
      if (url.pathname === '/rest/v1/rpc/delete_account') { await rows(sub, 'select delete_account()', []); return send(204); }
      if (url.pathname !== '/rest/v1/saves') return send(404, {});
      if (req.method === 'GET') { const keys = q.get('key')?.match(/^in\.\((.*)\)$/)?.[1]; return send(200, await rows(sub, `select key, rev${q.get('select')!.includes('data') ? ', data' : ''} from saves where $1::text[] is null or key = any($1) order by key`, [keys ? JSON.parse(`[${keys}]`) : null])); }
      const data = body.data === null ? null : JSON.stringify(body.data);
      if (req.method === 'POST') { await rows(sub, 'insert into saves (key, rev, data) values ($1, $2, $3::jsonb)', [body.key, body.rev, data]); return send(201); }
      return send(200, await rows(sub, 'update saves set rev = $1, data = $2::jsonb where key = $3 and rev = $4 returning key', [body.rev, data, q.get('key')!.slice(3), Number(q.get('rev')!.slice(3))]));
    } catch (e) { send((e as { code?: string }).code === '23505' ? 409 : 400, { message: (e as Error).message }); }
  });
}).listen(4876, '127.0.0.1');
