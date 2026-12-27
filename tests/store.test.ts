// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { totalXp, XP } from '../src/domain/game.ts';
import { childrenOf, descendantsOf, createMap } from '../src/domain/tree.ts';
import { DICT } from '../src/i18n/index.ts';
import { load, saveMany } from '../src/store/db.ts';
import { merge } from '../src/store/merge.ts';
import { useStore } from '../src/store/store.ts';

const s = () => useStore.getState();
const make = () => createMap({ title: 'Go', levels: ['A', 'B'], lang: 'en', source: 'user' }, [{ title: 'One', level: 0, children: [{ title: 'Leaf', level: 0 }] }, { title: 'Two', level: 0 }] as never);
beforeAll(() => s().init());
beforeEach(async () => { await s().wipe(); });

describe('store', () => {
  it('completes, undoes and never touches the sub-skills of a completed parent', () => {
    const m = make(); s().addMap(m);
    const [one] = childrenOf(m, m.rootId), leaf = childrenOf(m, one!.id)[0]!;
    s().complete(m.id, one!.id);
    expect(s().progress[m.id]?.[one!.id]?.completedAt).toBeTruthy();
    expect(s().progress[m.id]?.[leaf.id]?.completedAt).toBeFalsy();
    const xp = totalXp(s().events);
    expect(xp).toBeGreaterThan(0);
    s().undo();
    expect(s().progress[m.id]?.[one!.id]?.completedAt).toBeFalsy();
    expect(totalXp(s().events)).toBe(0);
  });
  it('marks a whole branch as known in one step, and takes it back in one step', () => {
    const m = make(); s().addMap(m);
    const [one] = childrenOf(m, m.rootId), ids = [one!.id, ...descendantsOf(m, one!.id).map((n) => n.id)], done = () => ids.filter((id) => s().progress[m.id]?.[id]?.completedAt).length;
    s().learn(m.id, ids[1]!, 50);
    s().complete(m.id, one!.id, false, true);
    expect(done()).toBe(ids.length);
    // Only the skill itself was earned here; the rest was known already.
    const xp = totalXp(s().events);
    expect(s().events.filter((e) => e.kind === 'complete')).toHaveLength(1);
    expect(s().progress[m.id]![ids[1]!]).toMatchObject({ known: true, learned: 50 });
    s().undo();
    expect(done()).toBe(0);
    expect(s().progress[m.id]![ids[1]!]!.learned).toBe(50);
    s().redo();
    expect(done()).toBe(ids.length);
    expect(totalXp(s().events)).toBe(xp);
    s().undo(); s().undo();
    expect(s().progress[m.id]?.[ids[1]!]?.learned ?? 0).toBe(0);
    s().redo(); s().redo();
    expect(done()).toBe(ids.length);
    // Something new after going back: there is nothing left to redo.
    s().undo(); s().learn(m.id, ids[1]!, 75); s().redo();
    expect(done()).toBe(0);
    expect(totalXp(s().events)).toBe(0);
  });
  it('gives the same XP only once, however often a skill is reopened', () => {
    const m = make(); s().addMap(m);
    const id = childrenOf(m, m.rootId)[1]!.id;
    s().complete(m.id, id);
    const xp = totalXp(s().events);
    for (let i = 0; i < 4; i++) { s().reopen(m.id, id); s().complete(m.id, id); }
    expect(totalXp(s().events)).toBe(xp);
  });
  it('is still there after a restart', async () => {
    const m = make(); s().addMap(m);
    const id = childrenOf(m, m.rootId)[1]!.id;
    s().complete(m.id, id); s().set({ lang: 'tr', pattern: 'helix' });
    await new Promise((r) => setTimeout(r, 700));
    vi.resetModules();
    const fresh = (await import('../src/store/store.ts')).useStore;
    await fresh.getState().init();
    expect(fresh.getState().maps[m.id]?.title).toBe('Go');
    expect(fresh.getState().progress[m.id]?.[id]?.completedAt).toBeTruthy();
    expect(fresh.getState().settings).toMatchObject({ lang: 'tr', pattern: 'helix' });
  });
  it('restores its own backup and refuses anything else', async () => {
    const m = make(); s().addMap(m);
    const raw = s().exportData();
    await s().wipe();
    expect(Object.keys(s().maps)).toHaveLength(0);
    for (const bad of ['', '{}', '[]', 'null', '{"app":"atlarea","format":1}', raw.replace(m.rootId, 'gone')]) expect(s().importData(bad)).toBe(false);
    expect(Object.keys(s().maps)).toHaveLength(0);
    expect(s().importData(raw)).toBe(true);
    expect(s().maps[m.id]?.title).toBe('Go');
    expect(raw).toContain('"app":"skillexp"');
    expect(s().importData(raw.replace('"app":"skillexp"', '"app":"atlarea"')), 'backup made before the rename').toBe(true);
  });
});

describe('two devices', () => {
  const clone = <X,>(x: X): X => structuredClone(x);
  const data = () => clone({ maps: s().maps, progress: s().progress, events: s().events, chests: s().chests });
  it('keeps what was learned on both, and pays the same skill once', async () => {
    const m = make(); s().addMap(m);
    const [one, two] = childrenOf(m, m.rootId), leaf = childrenOf(m, one!.id)[0]!;
    const base = s().exportData();
    s().complete(m.id, two!.id); s().complete(m.id, leaf.id); s().record(m.id, two!.id, { note: 'from the phone' });
    const phone = s().exportData(), phoneXp = totalXp(s().events);
    await s().wipe();
    expect(s().importData(base)).toBe(true);
    expect(s().progress[m.id]?.[two!.id]?.completedAt).toBeFalsy();
    s().complete(m.id, two!.id); s().record(m.id, two!.id, { note: 'from the computer' });
    s().grow(m.id, two!.id, [{ title: 'Only here', level: 0 }] as never, 'user');
    expect(s().importData(phone)).toBe(true);
    const p = s().progress[m.id]!;
    expect(p[two!.id]?.completedAt).toBeTruthy();
    expect(p[leaf.id]?.completedAt).toBeTruthy();
    expect(p[two!.id]?.note).toContain('phone');
    expect(p[two!.id]?.note).toContain('computer');
    expect(childrenOf(s().maps[m.id]!, two!.id)).toHaveLength(1);
    expect(totalXp(s().events)).toBe(phoneXp);
    const once = data();
    expect(s().importData(phone)).toBe(true);
    expect(data()).toEqual(once);
  });
  it('undoes an import exactly, also when older history was mixed in', async () => {
    const other = make(); s().addMap(other);
    s().complete(other.id, childrenOf(other, other.rootId)[1]!.id);
    const old = JSON.parse(s().exportData());
    for (const e of old.events) e.at -= 9e8;
    await s().wipe();
    const m = make(); s().addMap(m); s().complete(m.id, childrenOf(m, m.rootId)[1]!.id);
    const before = data();
    expect(s().importData(JSON.stringify(old))).toBe(true);
    s().complete(m.id, childrenOf(m, m.rootId)[0]!.id); s().undo();
    s().undo();
    expect(data()).toEqual(before);
  });
  it('pays every kind of work once, whichever device it was done on', async () => {
    const m = make(); s().addMap(m);
    const [one, two] = childrenOf(m, m.rootId), base = s().exportData();
    const e = { kind: 'link', text: 'x' } as const;
    s().complete(m.id, two!.id); const real = totalXp(s().events);
    s().addEvidence(m.id, one!.id, e); s().openChest(m.id, m.rootId, `c:${m.rootId}:a`);
    const phone = s().exportData();
    await s().wipe(); s().importData(base);
    s().complete(m.id, two!.id, true); s().addEvidence(m.id, one!.id, e); s().openChest(m.id, m.rootId, `c:${m.rootId}:b`);
    const pc = s().exportData();
    s().importData(phone);
    const want = real + XP.evidence + 2 * XP.chest;
    expect(totalXp(s().events)).toBe(want);
    const here = s().events.map((x) => x.id).sort();
    await s().wipe(); s().importData(phone); s().importData(pc);
    expect(totalXp(s().events)).toBe(want);
    expect(s().events.map((x) => x.id).sort()).toEqual(here);
  });
  it('pays again for a skill that an older backup completes again', () => {
    const m = make(); s().addMap(m);
    const id = childrenOf(m, m.rootId)[1]!.id;
    s().complete(m.id, id);
    const xp = totalXp(s().events), raw = s().exportData();
    s().reopen(m.id, id); s().importData(raw);
    expect(s().progress[m.id]?.[id]?.completedAt).toBeTruthy();
    expect(totalXp(s().events)).toBe(xp);
  });
  it('combines unsaved work with what another tab just saved', async () => {
    const m = make(); s().addMap(m);
    const [one, two] = childrenOf(m, m.rootId);
    await new Promise((r) => setTimeout(r, 300));
    const tab = new BroadcastChannel('atlarea'), at = Date.now(), event = { id: 'other', at, kind: 'complete', mapId: m.id, nodeId: one!.id, xp: 20 } as const;
    await saveMany([['events', [...s().events, event]], [`progress:${m.id}`, { [one!.id]: { learned: 0, reviews: 0, evidence: [], completedAt: at } }]]);
    s().complete(m.id, two!.id);
    tab.postMessage({ keys: ['events', `progress:${m.id}`, 'map:never-stored'], gone: [] });
    await new Promise((r) => setTimeout(r, 500));
    tab.close();
    expect(Object.keys(s().maps)).toEqual([m.id]);
    const p = (await load(`progress:${m.id}`)) as Record<string, { completedAt?: number }>;
    expect(p[one!.id]?.completedAt && p[two!.id]?.completedAt).toBeTruthy();
    expect(((await load('events')) as { id: string }[]).map((x) => x.id)).toEqual(s().events.map((x) => x.id));
    expect(s().events.some((x) => x.id === 'other') && s().events.some((x) => x.nodeId === two!.id)).toBe(true);
  });
  it('saves nothing when the stored data cannot be read', async () => {
    const m = make(); s().addMap(m);
    await new Promise((r) => setTimeout(r, 300));
    vi.resetModules();
    vi.doMock('../src/store/db.ts', () => ({ loadAll: () => Promise.reject(new Error('x')), saveMany: () => { throw new Error('must not save'); }, load: vi.fn(), clearAll: vi.fn() }));
    const fresh = (await import('../src/store/store.ts')).useStore;
    await fresh.getState().init();
    vi.doUnmock('../src/store/db.ts');
    expect(fresh.getState().unreadable).toBe(true);
    fresh.getState().addMap(make());
    await new Promise((r) => setTimeout(r, 300));
    expect(await load(`map:${m.id}`)).toBeTruthy();
  });
  it('adds skills from the older copy without breaking the tree', () => {
    const a = make(), b = clone(a), root = a.rootId;
    a.updatedAt = 2; b.updatedAt = 1;
    b.nodes.x = { ...b.nodes[root]!, id: 'x', parentId: root, title: 'X', prereqs: ['y'] };
    b.nodes.y = { ...b.nodes.x, id: 'y', parentId: 'x', title: 'Y', prereqs: ['x', 'gone'] };
    b.nodes.lost = { ...b.nodes.x, id: 'lost', parentId: 'nowhere', title: 'L', prereqs: [] };
    const of = (m: typeof a) => ({ maps: { [m.id]: m }, progress: {}, events: [], chests: {} });
    const out = merge(of(a), of(b)).maps[a.id]!;
    expect(out.nodes.x && out.nodes.y).toBeTruthy();
    expect(out.nodes.lost).toBeUndefined();
    expect(out.nodes.x!.prereqs.length + out.nodes.y!.prereqs.length).toBeLessThanOrEqual(1);
  });
});

describe('languages', () => {
  const keys = Object.keys(DICT.tr) as (keyof typeof DICT.tr)[];
  const slots = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();
  it.each(['az', 'en'] as const)('%s has every text with the same placeholders', (l) => {
    expect(Object.keys(DICT[l]).sort()).toEqual([...keys].sort());
    for (const k of keys) { expect(DICT[l][k].trim(), k).not.toBe(''); expect(slots(DICT[l][k]), k).toBe(slots(DICT.tr[k])); }
  });
});
