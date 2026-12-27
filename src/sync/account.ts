import { squeeze, unsqueeze } from '../lib/share.ts';
import type { AuthClient as Client, Session } from '@supabase/auth-js';
import { create } from 'zustand';
import { load, saveMany } from '../store/db.ts';
import { merge } from '../store/merge.ts';
import { flushNow, useStore } from '../store/store.ts';
import type { Data } from '../store/backup.ts';
import { synchronise, type Cloud, type Marks, type Row } from './sync.ts';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined, KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
/** Without an address and a public key in .env the app works as before, only without accounts. */
export const ACCOUNTS = !!URL_ && !!KEY;
const BASE = URL_ && URL.canParse(URL_) ? new URL(URL_).origin : '';
const SESSION = 'skillexp.auth';
export type LoginService = 'google' | 'github';

interface Account {
  state: 'checking' | 'out' | 'in';
  email?: string | undefined;
  sync: 'waiting' | 'busy' | 'done' | 'offline' | 'failed';
  /** Signing in did not work out. */
  refused: boolean;
}
export const useAccount = create<Account>()(() => ({ state: 'out', sync: 'waiting', refused: false }));
const set = useAccount.setState;

type Auth = InstanceType<typeof Client>;
let client: Promise<Auth> | undefined;
const auth = () => (client ??= import('@supabase/auth-js').then(({ AuthClient: A }) => {
  const a = new A({ url: `${BASE}/auth/v1`, headers: { apikey: KEY! }, storageKey: SESSION, flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true });
  a.onAuthStateChange((_event, session) => {
    set(session ? { state: 'in', email: session.user.email, refused: false } : { state: 'out', email: undefined, sync: 'waiting' });
    // The library waits for this function, so anything that asks it for the session has to come later.
    if (session) setTimeout(() => void syncNow(), 0);
  });
  return a;
}));
/** Ends the session on this device, also when the server cannot be told about it. */
const forget = async () => { const { error } = await (await auth()).signOut({ scope: 'local' }); if (error) localStorage.removeItem(SESSION); };
const session = async (): Promise<Session | null> => (await (await auth()).getSession()).data.session;

async function rest(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${BASE}/rest/v1/${path}`, { ...init, headers: { apikey: KEY!, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...init.headers }, cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!res.ok && res.status !== 409) throw new Error(`cloud answered ${res.status}`);
  return res;
}
/** Why a request to the friends service was turned down, in one word from the database. */
export class CloudError extends Error {}
/** Proof of who is asking, for the AI of the public site. */
export const bearer = async (): Promise<Record<string, string>> => { const s = useAccount.getState().state === 'out' ? null : await session(); return s ? { authorization: `Bearer ${s.access_token}` } : {}; };
/** Calls one of the functions in the database. Someone who is not signed in may only look at open profiles. */
export async function rpc(name: string, args: object = {}): Promise<unknown> {
  const s = useAccount.getState().state === 'out' ? null : await session();
  const res = await fetch(`${BASE}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: KEY!, 'content-type': 'application/json', ...(s ? { authorization: `Bearer ${s.access_token}` } : {}) }, body: JSON.stringify(args), cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  const body = await res.json().catch(() => null) as { message?: string } | null;
  if (!res.ok) throw new CloudError(res.status === 409 ? 'taken' : body?.message ?? String(res.status));
  return body;
}
/** Runs after everything of this person is safe in the cloud. */
export const afterSync = new Set<() => void>();
const quoted = (k: string) => `"${k.replace(/[\\"]/g, '\\$&')}"`;
const cloudOf = (token: string): Cloud => ({
  list: async () => (await rest(token, 'saves?select=key,rev&order=key&limit=1000')).json() as Promise<{ key: string; rev: number }[]>,
  async get(keys) {
    const out: Row[] = [];
    for (let i = 0; i < keys.length; i += 30) out.push(...(await (await rest(token, `saves?select=key,rev,data&key=in.(${encodeURIComponent(keys.slice(i, i + 30).map(quoted).join(','))})`)).json() as Row[]));
    return Promise.all(out.map(async (r) => { const z = (r.data as { z?: unknown } | null)?.z; return typeof z === 'string' ? { ...r, data: await unsqueeze(z) } : r; }));
  },
  async put({ key, rev, data: plain }) {
    // One row holds 2 MB at most, which a map of several thousand skills goes over.
    const data = plain && JSON.stringify(plain).length > 900_000 ? { z: await squeeze(plain) } : plain;
    if (rev === 1) return (await rest(token, 'saves', { method: 'POST', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ key, rev, data }) })).status !== 409;
    const res = await rest(token, `saves?select=key&key=eq.${encodeURIComponent(key)}&rev=eq.${rev - 1}`, { method: 'PATCH', headers: { prefer: 'return=representation' }, body: JSON.stringify({ rev, data }) });
    return res.status !== 409 && (await res.json() as unknown[]).length === 1;
  },
});

/** Whose data is on this device, and what was last agreed with the cloud. Without it the data belongs to nobody yet. */
interface Link { owner: string; marks: Marks }
const LINK = 'cloud', parked = (owner: string) => `parked:${owner}`;
const read = (): Data => { const { maps, progress, events, chests, profile } = useStore.getState(); return { maps, progress, events, chests, profile }; };
const apply = async (data: Data) => { useStore.getState().replaceData(data); await flushNow(); };
const EMPTY: Data = { maps: {}, progress: {}, events: [], chests: {} };

/** Makes the data on this device that of this person, without ever mixing two people. */
async function claim(owner: string): Promise<Link> {
  let link = await load(LINK) as Link | undefined;
  if (link?.owner === owner) return link;
  if (link) {
    // Someone else's data is still here, for example because their session ran out. It waits for them.
    await saveMany([[parked(link.owner), read()]], [LINK]);
    await apply(EMPTY);
  }
  const waiting = await load(parked(owner)) as Data | undefined;
  if (waiting) await apply(merge(read(), waiting));
  link = { owner, marks: {} };
  await saveMany([[LINK, link]], [parked(owner)]);
  return link;
}

/** One at a time, also across tabs: a sync must never run while another tab signs out and empties the device. */
let queue: Promise<unknown> = Promise.resolve();
function alone<T>(work: () => Promise<T>): Promise<T> {
  const run = () => ('locks' in navigator ? navigator.locks.request('skillexp-sync', work) as Promise<T> : work());
  const out = queue.then(run, run);
  queue = out.catch(() => {});
  return out;
}

/** Only one tab talks to the cloud, because the others may show slightly older data for a moment. */
let leader = false, again: ReturnType<typeof setTimeout> | undefined;
async function round(): Promise<boolean> {
  const s = await session();
  if (!s || !useStore.getState().ready || useStore.getState().unreadable) return false;
  const { owner, marks } = await claim(s.user.id);
  await synchronise({ read, apply, saveMarks: (m) => saveMany([[LINK, { owner, marks: m } satisfies Link]]).then(() => {}) }, cloudOf(s.access_token), marks);
  return true;
}
export async function syncNow(): Promise<boolean> {
  clearTimeout(again); again = undefined;
  if (!leader || useAccount.getState().state !== 'in') return false;
  set({ sync: 'busy' });
  try { const ok = await alone(round); 
    // Something changed while this was running: it goes with the next round, so not everything is saved yet.
    set({ sync: ok && !again ? 'done' : 'waiting' }); if (ok) afterSync.forEach((f) => f()); return ok; }
  catch (e) { console.warn('[sync]', (e as Error).message); set({ sync: navigator.onLine ? 'failed' : 'offline' }); return false; }
}

/** Called once when the app starts. */
export async function startAccounts() {
  if (!ACCOUNTS) return;
  const query = new URLSearchParams(location.search), code = query.get('code');
  let returning = false;
  try { returning = !!localStorage.getItem(SESSION); } catch { /* No storage, so nobody can be signed in. */ }
  // Back from the sign-in page: show whether it worked.
  if (code || query.has('error')) { history.replaceState(null, '', location.pathname); location.hash = '#/settings'; }
  if (query.has('error')) set({ refused: true });

  const lead = () => { leader = true; void syncNow(); };
  if ('locks' in navigator) void navigator.locks.request('skillexp-leader', () => { lead(); return new Promise<never>(() => {}); }); else lead();
  let seen = read();
  useStore.subscribe(() => {
    const now = read();
    if (now.maps === seen.maps && now.progress === seen.progress && now.events === seen.events && now.chests === seen.chests && now.profile === seen.profile) return;
    seen = now;
    if (useAccount.getState().state !== 'in') return;
    clearTimeout(again); again = setTimeout(() => void syncNow(), 2500);
    if (useAccount.getState().sync === 'done') set({ sync: 'waiting' });
  });
  addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void syncNow(); });
  setInterval(() => { if (!document.hidden) void syncNow(); }, 120_000);

  // People who never signed in do not have to load anything for it.
  if (!code && !returning) return;
  set({ state: 'checking' });
  try {
    const a = await auth();
    if (code) { const { error } = await a.exchangeCodeForSession(code); if (error) set({ refused: true }); }
    if (!(await session())) set({ state: 'out' });
  } catch { set({ state: 'out', refused: !!code }); }
}

export async function services(): Promise<(LoginService | 'email')[]> {
  const res = await fetch(`${BASE}/auth/v1/settings`, { headers: { apikey: KEY! }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(String(res.status));
  const { external } = await res.json() as { external?: Record<string, boolean> };
  return (['google', 'github', 'email'] as const).filter((s) => external?.[s]);
}
/** What went wrong, as the last part of a text key. */
export type LoginProblem = 'bad' | 'taken' | 'weak' | 'wait' | 'refused' | 'failed' | 'wrong' | 'unconfirmed' | 'human' | 'differ';
const problemOf = (e: { status?: number | undefined; code?: string | undefined }): LoginProblem => e.status === 429 ? 'wait' : e.code === 'captcha_failed' ? 'human' : e.code === 'email_not_confirmed' ? 'unconfirmed'
  : e.code === 'invalid_credentials' ? 'bad' : e.code === 'user_already_exists' || e.code === 'email_exists' ? 'taken' : e.code === 'weak_password' ? 'weak'
  // Supabase writes only to the owner's own team until the owner connects a mail service.
  : e.code === 'email_address_not_authorized' || e.code === 'email_address_invalid' ? 'refused' : 'failed';
/** Signs in, or opens an account. "confirm" means the address has to be confirmed first with a code from an email, if the owner asks for that. */
export async function withPassword(email: string, password: string, fresh: boolean, captchaToken?: string): Promise<LoginProblem | 'confirm' | 'done'> {
  await flushNow();
  const a = await auth(), human = captchaToken ? { captchaToken } : {};
  if (!fresh) {
    const { error } = await a.signInWithPassword({ email, password, options: human });
    return error ? problemOf(error) : 'done';
  }
  const { data, error } = await a.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname, ...human } });
  if (error) return problemOf(error);
  if (data.session) return 'done';
  // With confirmation on, Supabase answers for a known address with a made-up person who has no identities.
  return data.user?.identities?.length === 0 ? 'taken' : 'confirm';
}
/** For a forgotten password: a code by email. Does not tell whether the address has an account. */
export async function sendCode(email: string, captchaToken?: string): Promise<LoginProblem | 'sent'> {
  const { error } = await (await auth()).signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname, ...(captchaToken ? { captchaToken } : {}) } });
  return !error || error.code === 'otp_disabled' || error.code === 'user_not_found' ? 'sent' : problemOf(error);
}
/** Signs in with the code from the email and, for a forgotten password, sets the new one. */
export async function enterCode(email: string, token: string, password?: string): Promise<LoginProblem | 'done'> {
  const a = await auth(), { error } = await a.verifyOtp({ email, token, type: 'email' });
  if (error) return error.status === 403 || error.status === 400 ? 'wrong' : problemOf(error);
  if (password) await a.updateUser({ password });
  return 'done';
}
export async function setPassword(password: string): Promise<LoginProblem | 'done'> {
  const { error } = await (await auth()).updateUser({ password });
  return !error || error.code === 'same_password' ? 'done' : problemOf(error);
}
export async function signIn(provider: LoginService) {
  await flushNow();
  const { error } = await (await auth()).signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
  if (error) set({ refused: true });
}
/** Leaves nothing readable behind for the next person, but never throws away what the cloud does not have yet. */
export async function signOut() {
  const safe = await syncNow();
  await alone(async () => {
    const link = await load(LINK) as Link | undefined;
    // The link goes first: without it nobody can mistake the emptied device for a deletion.
    await saveMany(link && !safe ? [[parked(link.owner), read()]] : [], [LINK]);
    await forget();
    set({ state: 'out', email: undefined, sync: 'waiting' });
    await apply(EMPTY);
  });
}
/** Deletes the account and everything stored for it. The maps on this device stay. */
export const deleteAccount = () => alone(async () => {
  const s = await session();
  if (!s) throw new Error('signed out');
  await rest(s.access_token, 'rpc/delete_account', { method: 'POST', body: '{}' });
  await saveMany([], [LINK]);
  await forget();
  set({ state: 'out', email: undefined, sync: 'waiting' });
});
