import { describe, expect, it } from 'vitest';
import { reviewAnswer } from '../src/domain/ai-schema.ts';
import { crownsOf } from '../src/domain/progress.ts';
import { createMap } from '../src/domain/tree.ts';
import { marksOf, mergeTries, ranking, rootKey, taskKey, type Rival } from '../src/domain/tries.ts';
import type { Practice, SkillMap } from '../src/domain/types.ts';
import { adopt, mapFile, mapLink, readLink, readMap } from '../src/lib/share.ts';
import { fromBackup, toBackup } from '../src/store/backup.ts';
import { borrow, mergeProgress } from '../src/store/merge.ts';

const small = (): SkillMap => createMap({ title: 'Knots', domain: 'general', levels: ['Basics', 'Next'], lang: 'en', source: 'user' }, [{ title: 'Bowline' }, { title: 'Reef knot' }]);
const rival = (handle: string, score: number, at: number, verdict?: Rival['verdict']): Rival => ({ handle, name: handle, score, at, answer: `${handle} says`, verdict });

describe('marks', () => {
  it('counts the score from the named losses, and no part loses more than it is worth', () => {
    const r = marksOf([{ part: 'why', points: 13, what: 'no steps' }, { part: 'why', points: 13, what: 'still none' }, { part: 'exact', points: 2.4, what: 'sign' }, { part: 'full', points: 0, what: 'nothing' }]);
    expect(r).toMatchObject({ score: 78, parts: { right: 40, full: 25, why: 0, exact: 13 } });
    expect(r.losses.map((l) => l.points)).toEqual([13, 7, 2]);
    expect(100 - r.losses.reduce((s, l) => s + l.points, 0)).toBe(r.score);
    expect(marksOf([]).score).toBe(100);
    expect(marksOf((['right', 'full', 'why', 'exact'] as const).map((part) => ({ part, points: 100, what: 'all' }))).score).toBe(0);
  });
  it('does not take an answer called wrong without a reason for a full score', () => {
    expect(reviewAnswer.safeParse({ losses: [], total: 40, feedback: 'Wrong.' }).success).toBe(false);
    expect(reviewAnswer.parse({ losses: [], total: 100, feedback: 'Right.' }).score).toBe(100);
    expect(reviewAnswer.parse({ losses: [{ part: 'right', points: '7', what: 'slip' }, { part: 'style', points: 9, what: 'x' }], total: 93, feedback: '' })).toMatchObject({ score: 93, losses: [{ points: 7 }] });
    expect(reviewAnswer.safeParse({ losses: [{ part: 'style', points: 9, what: 'x' }], total: 91, feedback: '' }).success).toBe(false);
  });
});

describe('best and latest answer', () => {
  const best = (score: number, at: number) => ({ best: { score, at, answer: `a${at}` }, last: { score, at } });
  it('two devices keep the higher best one, the later last one and the hint', () => {
    const a = { t: { ...best(80, 5), hint: ['one', 'two', 'three'] } }, b = { t: best(70, 9), u: best(10, 1) };
    for (const m of [mergeTries(a, b)!, mergeTries(b, a)!]) expect(m).toEqual({ t: { best: a.t.best, last: { score: 70, at: 9 }, hint: a.t.hint }, u: b.u });
    expect(mergeTries({ t: best(100, 9) }, { t: best(100, 3) })!.t!.best!.at).toBe(3);
    const p = { learned: 0, reviews: 0, evidence: [] };
    expect(mergeProgress({ n: { ...p, tries: a } }, { n: p }).n!.tries).toEqual(a);
  });
  it('travels in a backup, and never with a map that is sent', () => {
    const m = small(), id = Object.keys(m.nodes)[1]!, progress = { [m.id]: { [id]: { learned: 0, reviews: 0, evidence: [], tries: { t: { ...best(64, 5), hint: ['x'] } } } } };
    expect(fromBackup(toBackup({ maps: { [m.id]: m }, progress, events: [], chests: {} }))!.progress).toEqual(progress);
    expect(mapFile(m)).not.toContain('tries');
  });
  it('a proven answer brings the third crown', () => {
    const p = { learned: 100, completedAt: 1, practicedAt: 1, reviews: 0, evidence: [] };
    expect(crownsOf({ ...p, tries: { t: best(89, 1) } })).toBe(2);
    expect(crownsOf({ ...p, tries: { t: best(90, 1) } })).toBe(3);
    expect(crownsOf({ ...p, completedAt: undefined as never, tries: { t: best(90, 1) } })).toBe(0);
  });
});

describe('ranking', () => {
  const mine = { score: 100, at: 50, answer: 'mine' }, order = (r: Rival[]) => ranking(mine, r).map((p) => p.who?.handle ?? 'me');
  it('the higher score first; with the same score the verdict, and without one the earlier answer', () => {
    expect(order([rival('a', 90, 1), rival('b', 100, 80), rival('c', 100, 20)])).toEqual(['c', 'me', 'b', 'a']);
    expect(order([rival('b', 100, 80, { wins: false, reason: '' }), rival('c', 100, 20, { wins: true, reason: '' })])).toEqual(['b', 'me', 'c']);
    expect(ranking(mine, [rival('b', 100, 80), rival('a', 90, 1)]).map((p) => p.tied)).toEqual([false, true, false]);
    expect(ranking(undefined, [rival('a', 10, 1), rival('b', 20, 2)]).map((p) => [p.place, p.who!.handle])).toEqual([[1, 'b'], [2, 'a']]);
  });
});

describe('the same map in two hands', () => {
  it('is recognised after sending it, after a link and after a translation', async () => {
    const m = small(), task: Practice = { id: 'p1', title: 'Tie', detail: 'Tie it ten times.', criteria: [] };
    expect(rootKey(adopt(readMap(mapFile(m))!))).toBe(rootKey(m));
    const link = async (x: SkillMap) => (await readLink((await mapLink(x, 'https://example.test/')).split('/').at(-1)!))!;
    const one = await link(m), other = await link({ ...small(), title: 'Chess' });
    expect(rootKey(one)).toBe(rootKey(adopt(one)));
    expect(rootKey(one)).not.toBe(rootKey(other));
    expect(taskKey(m, task)).toBe(taskKey(m, { ...task, detail: { en: 'Tie it ten times.', az: 'On dəfə bağla.' } }));
    expect(taskKey(m, task)).not.toBe(taskKey(m, { ...task, detail: 'Tie it blind.' }));
  });
  it('takes over new skills and tasks, and changes nothing of the own ones', () => {
    const m = small(), theirs = adopt(m), id = Object.keys(m.nodes)[1]!, task: Practice = { id: 'p1', title: 'Tie', detail: 'Tie it.', criteria: [] };
    theirs.nodes = { ...theirs.nodes, x1: { ...theirs.nodes[id]!, id: 'x1', parentId: id, title: 'One-handed' }, x2: { ...theirs.nodes[id]!, id: 'x2', parentId: 'x1', title: 'Blind' }, [id]: { ...theirs.nodes[id]!, title: 'Renamed', practices: [task] } };
    const r = borrow(m, theirs);
    expect(r.added).toBe(3);
    expect(r.map.nodes[id]).toMatchObject({ title: 'Bowline', practices: [task] });
    expect(r.map.nodes.x2!.parentId).toBe('x1');
    expect(borrow(r.map, theirs).added).toBe(0);
    expect(borrow(theirs, m).added).toBe(0);
    expect(m.nodes[id]!.practices).toBeUndefined();
  });
});
