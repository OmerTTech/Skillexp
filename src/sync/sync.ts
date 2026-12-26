import type { Profile } from '../domain/profile.ts';
import type { ActivityEvent, MapProgress, SkillMap } from '../domain/types.ts';
import { fromBackup, toBackup, type Data } from '../store/backup.ts';
import { merge } from '../store/merge.ts';

/** One stored thing: a map, its progress, one month of history, or the chests. */
export type Records = Record<string, unknown>;
/** What this device and the cloud last agreed on, per record. An empty hash stands for "deleted". */
export type Marks = Record<string, { rev: number; hash: string }>;
export interface Row { key: string; rev: number; data: unknown }
export interface Cloud {
  list(): Promise<{ key: string; rev: number }[]>;
  get(keys: string[]): Promise<Row[]>;
  /** False when another device was faster. */
  put(row: Row): Promise<boolean>;
}
/** The part of the app that the sync works on. `apply` ends once the data is safely stored on this device. */
export interface Device { read(): Data; apply(data: Data): Promise<void>; saveMarks(marks: Marks): Promise<void> }

const month = (at: number) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '1970-01' : d.toISOString().slice(0, 7); };
export function toRecords(d: Data): Records {
  const out: Records = {};
  for (const [id, m] of Object.entries(d.maps)) out[`map:${id}`] = m;
  for (const [id, p] of Object.entries(d.progress)) if (d.maps[id] && Object.keys(p).length) out[`progress:${id}`] = p;
  for (const e of d.events) ((out[`events:${month(e.at)}`] ??= []) as ActivityEvent[]).push(e);
  if (Object.keys(d.chests).length) out.chests = d.chests;
  if (d.profile) out.profile = d.profile;
  return out;
}
export function fromRecords(r: Records): Data {
  const d: Data = { maps: {}, progress: {}, events: [], chests: {} };
  for (const [k, v] of Object.entries(r)) {
    const id = k.slice(k.indexOf(':') + 1);
    if (k.startsWith('map:')) d.maps[id] = v as SkillMap;
    else if (k.startsWith('progress:')) d.progress[id] = v as MapProgress;
    else if (k.startsWith('events:')) d.events.push(...(v as ActivityEvent[]));
    else if (k === 'chests') d.chests = v as Data['chests'];
    else if (k === 'profile') d.profile = v as Profile;
  }
  d.events.sort((a, b) => a.at - b.at);
  return d;
}

/** The database returns fields in its own order, so they are sorted before comparing. */
const plain = (v: unknown): unknown => Array.isArray(v) ? v.map(plain)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)])) : v;
const known = new WeakMap<object, string>();
export function hash(v: unknown): string {
  if (v === undefined || v === null) return '';
  const before = known.get(v as object);
  if (before) return before;
  const text = JSON.stringify(plain(v));
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const out = `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}.${text.length}`;
  known.set(v as object, out);
  return out;
}

export class CloudDataError extends Error {}
/** Rows are checked like a backup file: whatever is stored there must not be able to break the app. */
function checked(rows: Row[]): Map<string, { rev: number; data: unknown }> {
  const full = rows.filter((r) => r.data !== null && r.data !== undefined);
  const data = fromBackup(toBackup(fromRecords(Object.fromEntries(full.map((r) => [r.key, r.data])))));
  if (!data) throw new CloudDataError('the stored data is not valid');
  const maps = toRecords({ ...data, progress: {} });
  for (const [id, p] of Object.entries(data.progress)) maps[`progress:${id}`] = p;
  return new Map(rows.map((r) => [r.key, { rev: r.rev, data: r.data === null ? undefined : maps[r.key] }]));
}

/**
 * Brings both sides together. For every record: if only one side changed it since the last time, that side counts, also
 * when it deleted or reopened something. If both did, they are combined, so that nothing learned is lost.
 */
export async function synchronise(device: Device, cloud: Cloud, start: Marks): Promise<Marks> {
  let marks = { ...start };
  for (let round = 0; round < 6; round++) {
    const news = (await cloud.list()).filter((r) => r.rev !== marks[r.key]?.rev).map((r) => r.key);
    const rows = news.length ? checked(await cloud.get(news)) : new Map<string, { rev: number; data: unknown }>();

    // From here to `apply` nothing waits, so nothing the person does in the meantime can get lost.
    const local = toRecords(device.read()), next = { ...local }, both: Records = {};
    const edited = (k: string) => hash(local[k]) !== (marks[k]?.hash ?? '');
    for (const [k, { data }] of rows) {
      if (hash(data) === hash(local[k])) continue;
      if (data === undefined) {
        const keep = edited(k) || (k.startsWith('map:') ? edited(`progress:${k.slice(4)}`) : k.startsWith('progress:') && edited(`map:${k.slice(9)}`));
        if (!keep) delete next[k];
      } else if (!edited(k) || local[k] === undefined) next[k] = data;
      else both[k] = data;
    }
    const agreed = { ...marks };
    for (const [k, r] of rows) agreed[k] = { rev: r.rev, hash: hash(r.data) };
    const conflict = Object.keys(both).length > 0;
    if (conflict || Object.keys(next).length !== Object.keys(local).length || Object.keys(next).some((k) => next[k] !== local[k])) {
      await device.apply(conflict ? merge(fromRecords(next), fromRecords(both), true) : fromRecords(next));
    }
    // Only now: marks that are ahead of the stored data would make old data look like a new change.
    if (rows.size) { marks = agreed; await device.saveMarks(marks); }

    const now = toRecords(device.read());
    let late = false;
    for (const k of new Set([...Object.keys(now), ...Object.keys(marks)])) {
      const h = hash(now[k]);
      if (h === (marks[k]?.hash ?? '')) continue;
      const rev = (marks[k]?.rev ?? 0) + 1;
      if (!(await cloud.put({ key: k, rev, data: now[k] ?? null }))) { late = true; break; }
      marks = { ...marks, [k]: { rev, hash: h } };
      await device.saveMarks(marks);
    }
    if (!late) return marks;
  }
  throw new Error('other devices keep changing the same records');
}
