import { describe, expect, it } from 'vitest';
import { totalXp } from '../src/domain/game.ts';
import { createMap, childrenOf } from '../src/domain/tree.ts';
import { emptyProgress } from '../src/domain/progress.ts';
import type { ActivityEvent, SkillMap } from '../src/domain/types.ts';
import type { Data } from '../src/store/backup.ts';
import { hash, synchronise, toRecords, type Cloud, type Marks, type Row } from '../src/sync/sync.ts';

const EMPTY: Data = { maps: {}, progress: {}, events: [], chests: {} };
const map = (title = 'Chess'): SkillMap => createMap({ title, levels: [], lang: 'en', source: 'user' }, [{ title: 'Openings' }, { title: 'Tactics' }]);
/** Like the real table: fields come back in another order, and an old revision is refused. */
function store() {
  const rows = new Map<string, { rev: number; data: unknown }>();
  const shuffled = (v: unknown): unknown => Array.isArray(v) ? v.map(shuffled) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffled(x)])) : v;
  let puts = 0, before: (() => void) | undefined;
  const cloud: Cloud = {
    list: async () => [...rows].map(([key, { rev }]) => ({ key, rev })),
    get: async (keys) => keys.flatMap((key): Row[] => { const r = rows.get(key); return r ? [{ key, rev: r.rev, data: shuffled(r.data) }] : []; }),
    put: async ({ key, rev, data }) => {
      const hook = before; before = undefined; hook?.();
      if ((rows.get(key)?.rev ?? 0) !== rev - 1) return false;
      rows.set(key, { rev, data: JSON.parse(JSON.stringify(data)) }); puts++; return true;
    },
  };
  return { rows, cloud, puts: () => puts, once: (f: () => void) => { before = f; } };
}
function device(data: Data = EMPTY) {
  const d = { data, marks: {} as Marks, applied: 0, sync: async (cloud: Cloud) => { d.marks = await synchronise({ read: () => d.data, apply: async (next) => { d.data = next; d.applied++; }, saveMarks: async (m) => { d.marks = m; } }, cloud, d.marks); } };
  return d;
}
let n = 0;
const event = (kind: ActivityEvent['kind'], m: SkillMap, node: string, xp: number, at = Date.UTC(2026, 11, 26) + n): ActivityEvent => ({ id: `e${n++}`, at, kind, mapId: m.id, nodeId: node, xp });
const act = (d: { data: Data }, m: SkillMap, node: string, done: boolean, xp = 10) => {
  const { completedAt: _c, ...rest } = d.data.progress[m.id]?.[node] ?? emptyProgress();
  d.data = { ...d.data, progress: { ...d.data.progress, [m.id]: { ...d.data.progress[m.id], [node]: { ...rest, ...(done ? { completedAt: 1 + n } : {}) } } }, events: [...d.data.events, event(done ? 'complete' : 'reopen', m, node, done ? xp : -xp)] };
};
const same = (a: Data, b: Data) => { const x = toRecords(a), y = toRecords(b); expect(Object.keys(x).sort()).toEqual(Object.keys(y).sort()); for (const k in x) expect(hash(x[k]), k).toBe(hash(y[k])); };

describe('two devices of one person', () => {
  const pair = async () => {
    const m = map(), s = store(), a = device({ ...EMPTY, maps: { [m.id]: m }, events: [event('create', m, m.rootId, 0)] }), b = device(), [x, y] = childrenOf(m, m.rootId).map((c) => c.id) as [string, string];
    await a.sync(s.cloud); await b.sync(s.cloud); same(a.data, b.data);
    return { m, s, a, b, x, y };
  };
  it('get the same maps, and quiet rounds send nothing', async () => {
    const { s, a, b } = await pair(), sent = s.puts(), changed = a.applied + b.applied;
    await a.sync(s.cloud); await b.sync(s.cloud);
    expect(s.puts()).toBe(sent); expect(a.applied + b.applied).toBe(changed);
  });
  it('keep what was learned on both while offline, and pay one skill once', async () => {
    const { m, s, a, b, x, y } = await pair();
    act(a, m, x, true); act(b, m, x, true); act(b, m, y, true);
    await a.sync(s.cloud); await b.sync(s.cloud); await a.sync(s.cloud); same(a.data, b.data);
    expect(a.data.progress[m.id]![x]!.completedAt).toBeTruthy(); expect(a.data.progress[m.id]![y]!.completedAt).toBeTruthy();
    expect(totalXp(a.data.events)).toBe(20);
  });
  it('carry over that a skill was reopened, also when the other one learned something else', async () => {
    const { m, s, a, b, x, y } = await pair();
    act(a, m, x, true); await a.sync(s.cloud); await b.sync(s.cloud);
    act(a, m, x, false); await a.sync(s.cloud); await b.sync(s.cloud);
    expect(b.data.progress[m.id]![x]!.completedAt).toBeUndefined(); expect(totalXp(b.data.events)).toBe(0);
    act(a, m, x, true); await a.sync(s.cloud); await b.sync(s.cloud);
    act(a, m, x, false); b.data = { ...b.data, events: [...b.data.events, event('learn', m, y, 3)] };
    await a.sync(s.cloud); await b.sync(s.cloud); await a.sync(s.cloud); same(a.data, b.data);
    expect(totalXp(a.data.events)).toBe(3);
  });
  it('carry over a deleted map, but not over work done on it elsewhere', async () => {
    const one = await pair();
    one.a.data = { ...one.a.data, maps: {}, progress: {} }; await one.a.sync(one.s.cloud); await one.b.sync(one.s.cloud);
    expect(one.b.data.maps).toEqual({}); same(one.a.data, one.b.data);
    const two = await pair();
    two.a.data = { ...two.a.data, maps: {}, progress: {} }; act(two.b, two.m, two.x, true);
    await two.a.sync(two.s.cloud); await two.b.sync(two.s.cloud); await two.a.sync(two.s.cloud); same(two.a.data, two.b.data);
    expect(two.a.data.maps[two.m.id]).toBeTruthy(); expect(two.a.data.progress[two.m.id]![two.x]!.completedAt).toBeTruthy();
  });
  it('survive a race and something learned during the sync', async () => {
    const { m, s, a, b, x, y } = await pair();
    act(a, m, x, true); act(b, m, y, true);
    // b becomes faster in the middle of a's upload.
    let other: Promise<void> | undefined; s.once(() => { other = b.sync(s.cloud); });
    await a.sync(s.cloud); await other; await a.sync(s.cloud); await b.sync(s.cloud); await a.sync(s.cloud); same(a.data, b.data);
    expect(totalXp(a.data.events)).toBe(20);
  });
  it('do not send old data after being closed between storing and remembering', async () => {
    const { m, s, a, b, x } = await pair();
    act(a, m, x, true); await a.sync(s.cloud);
    const old = b.marks; await b.sync(s.cloud); b.marks = old;
    const sent = s.puts(); await b.sync(s.cloud); expect(s.puts()).toBe(sent); same(a.data, b.data);
  });
  it('refuse damaged data from the cloud instead of showing it', async () => {
    const { m, s, b } = await pair(), before = b.data;
    s.rows.set(`map:${m.id}`, { rev: 9, data: { id: m.id, nodes: 'broken' } });
    await expect(b.sync(s.cloud)).rejects.toThrow('not valid'); expect(b.data).toBe(before);
  });
  it('end up equal after any mix of changes', async () => {
    let seed = 11; const next = (k: number) => { seed = (seed * 48271) % 2147483647; return seed % k; };
    for (let run = 0; run < 60; run++) {
      const { m, s, a, b, x, y } = await pair();
      for (let i = 0; i < 12; i++) {
        const d = next(2) ? a : b, node = next(2) ? x : y, what = next(6);
        if (what < 3 && d.data.maps[m.id]) act(d, m, node, !d.data.progress[m.id]?.[node]?.completedAt);
        else if (what === 3) await d.sync(s.cloud);
        else if (what === 4) { const extra = map(`M${i}`); d.data = { ...d.data, maps: { ...d.data.maps, [extra.id]: extra } }; }
        else if (next(4) === 0) { const { [m.id]: _m, ...maps } = d.data.maps, { [m.id]: _p, ...progress } = d.data.progress; d.data = { ...d.data, maps, progress }; }
      }
      for (let i = 0; i < 2; i++) { await a.sync(s.cloud); await b.sync(s.cloud); }
      await a.sync(s.cloud); same(a.data, b.data);
      const sent = s.puts(); await a.sync(s.cloud); await b.sync(s.cloud); expect(s.puts()).toBe(sent);
    }
  });
});
