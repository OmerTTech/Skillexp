// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { judgeAnswer, questionsAnswer } from '../src/domain/ai-schema.ts';
import { chatPrompt, readTranslation, repairPrompt, timeText, translatePrompt } from '../src/domain/chat-prompt.ts';
import { askable, interviewPrompt, readInterview, stillAsking } from '../src/domain/interview.ts';
import { evaluate, reviewDue } from '../src/domain/progress.ts';
import { budget, checkMap } from '../src/domain/quality.ts';
import { createMap, type Proposal } from '../src/domain/tree.ts';
import type { MapProgress } from '../src/domain/types.ts';
import { dayKey, minutesOf, timed, weekPlan, weekStart } from '../src/domain/week.ts';
import { fromBackup, toBackup } from '../src/store/backup.ts';
import { merge } from '../src/store/merge.ts';
import { useStore } from '../src/store/store.ts';

const map = () => createMap({ title: 'Cooking', levels: ['A', 'B'], lang: 'en', source: 'user' }, [
  { title: 'Knife', level: 0, children: [{ title: 'Hold', level: 0, hours: [1, 3] }, { title: 'Slice', level: 0, hours: [2, 4] }, { title: 'Dice', level: 0, hours: [2, 6] }] },
  { title: 'Heat', level: 0, children: [{ title: 'Fry', level: 0, hours: [4, 8] }] }]);
const idOf = (m: ReturnType<typeof map>, title: string) => Object.values(m.nodes).find((n) => n.title === title)!.id;

describe('map check', () => {
  const HOURS: [number, number][] = [[1, 3], [2, 4], [3, 6], [4, 8], [6, 12]];
  const made: Proposal[] = Array.from({ length: 10 }, (_, b) => ({ title: `Branch ${b}`, level: 0, hours: [18, 30], tier: 'core', children: [0, 0, 1, 1, 2, 3, 4].map((l, i) => ({ title: `Skill ${b}.${i}`, level: l, hours: HOURS[l]!, tier: 'core' })) }));
  const real: Proposal[] = Array.from({ length: 10 }, (_, b) => ({ title: `Branch ${b}`, level: 0, hours: [18, 30], tier: 'core', children: [1, 0, 0, 2, 0, 1].map((l, i) => ({ title: `Skill ${b}.${i}`, level: l, hours: [1 + ((b * i) % 4), 4 + ((b + i) % 5)], tier: i % 2 ? 'core' : 'optional', ...(i ? { after: [`Skill ${b}.${i - 1}`] } : {}) })) }));
  it('sees a pattern, a missing order, too little time and repetitions', () => {
    const twice = [...made, { title: 'More', level: 0, hours: [1, 2] as [number, number], children: [{ title: 'Skill 0.0', level: 0, hours: [1, 3] as [number, number] }, { title: 'skill 1.1', level: 0, hours: [1, 3] as [number, number] }] }];
    const flaws = checkMap(twice, 100);
    expect(flaws.map((f) => f.kind)).toEqual(['pattern', 'order', 'time', 'repeats']);
    expect(flaws[2]).toMatchObject({ a: 190, n: 100 });
    expect(flaws[3]).toMatchObject({ n: 2 });
  });
  it('finds nothing in a map with judgement, and does not judge a plain list or a small one', () => {
    expect(checkMap(real, 5000)).toEqual([]);
    expect(checkMap(made.map(({ title, children }) => ({ title, children: children!.map((c) => ({ title: c.title })) })))).toEqual([]);
    expect(checkMap(made.slice(0, 1))).toEqual([]);
  });
  it('counts the hours until a day, and only when both are known', () => {
    expect(budget(10, '2027-01-24', new Date(2026, 11, 27))).toBe(40);
    expect(budget(10, undefined)).toBeUndefined();
    expect(budget(undefined, '2099-01-01')).toBeUndefined();
    expect(budget(10, '2020-01-01')).toBeUndefined();
  });
  it('tells the chat what to repair, and the first prompt how much time there is', () => {
    const p = repairPrompt({ subject: 'Cooking', goal: 'a job', time: timeText(8, '2027-06-01', 180), lang: 'en', count: 80, flaws: checkMap(made, 100) });
    expect(p).toContain('0 of 80 skills');
    expect(p).toContain('there are only 100');
    expect(p).toContain('8 hours a week, until 2027-06-01, about 180 hours in total');
    expect(p).not.toMatch(/undefined|\bcontinue\b/i);
    expect(chatPrompt({ subject: 'X', goal: '', known: '', levels: [], lang: 'en', time: '5 hours a week' })).toContain('Time: 5 hours a week');
    expect(chatPrompt({ subject: 'X', goal: '', known: '', levels: [], lang: 'en', time: '' })).not.toContain('\nTime:');
  });
});

describe('week', () => {
  const now = new Date(2026, 11, 30, 12);
  it('begins on Monday', () => { expect(dayKey(weekStart(now))).toBe('2026-12-28'); expect(dayKey(weekStart(new Date(2026, 11, 27, 23)))).toBe('2026-12-21'); expect(dayKey(weekStart(new Date(2026, 11, 28)))).toBe('2026-12-28'); });
  it('takes the next skills until the hours are full, and counts what is done', () => {
    const m = map(), names = (l: { title: unknown }[]) => l.map((n) => n.title);
    expect(names(weekPlan(m, evaluate(m, {}, now.getTime()), {}, 5, now).next)).toEqual(['Hold', 'Slice']);
    const p: MapProgress = { [idOf(m, 'Hold')]: { learned: 0, reviews: 0, evidence: [], completedAt: new Date(2026, 11, 29).getTime(), time: { '2026-12-29': 50, '2026-12-20': 30 } } };
    const w = weekPlan(m, evaluate(m, p, now.getTime()), p, 5, now);
    expect([names(w.done), names(w.next), w.minutes]).toEqual([['Hold'], ['Slice'], 50]);
    const known = { [idOf(m, 'Hold')]: { ...p[idOf(m, 'Hold')]!, known: true } };
    expect(weekPlan(m, evaluate(m, known, now.getTime()), known, 5, now).done).toEqual([]);
  });
  it('begins a skill that is larger than the week', () => { const m = createMap({ title: 'X', levels: ['A'], lang: 'en', source: 'user' }, [{ title: 'Big', hours: [40, 60] }, { title: 'Next', hours: [1, 1] }]); expect(weekPlan(m, evaluate(m, {}), {}, 3).next).toHaveLength(1); });
  it('compares estimate and reality only for finished, timed skills', () => {
    const m = map(), base = { learned: 0, reviews: 0, evidence: [] };
    expect(timed(m, { [idOf(m, 'Hold')]: { ...base, completedAt: 1, time: { '2026-12-01': 90 } }, [idOf(m, 'Dice')]: { ...base, time: { '2026-12-01': 60 } } })).toEqual({ n: 1, hours: [1, 3], minutes: 90 });
  });
});

describe('interview', () => {
  it('asks about finished skills and reads the verdict back, also with marks and numbers around it', () => {
    const m = map(), p: MapProgress = Object.fromEntries(['Hold', 'Slice', 'Dice'].map((t) => [idOf(m, t), { learned: 0, reviews: 0, evidence: [], completedAt: 1 }]));
    const nodes = askable(m, p);
    expect(nodes.map((n) => n.title).sort()).toEqual(['Dice', 'Hold', 'Slice']);
    expect(interviewPrompt({ map: 'Cooking', goal: '', lang: 'en', skills: nodes.map((n) => String(n.title)) })).toContain('- Slice');
    expect(readInterview('It went well.\n```\n- **Hold** {strong}\n2. slice {Weak}\n- Dice {ok}\n- Fry {weak}\n- Hold {weak}\n```', nodes)).toEqual({ strong: [idOf(m, 'Hold')], ok: [idOf(m, 'Dice')], weak: [idOf(m, 'Slice')] });
    expect(readInterview('nothing here', nodes)).toEqual({ strong: [], ok: [], weak: [] });
  });
});

describe('answers that come back from a chat', () => {
  it('reads a verdict from a table, from words of the site languages and with HTML names', () => {
    const m = createMap({ title: 'HTML', levels: ['A'], lang: 'az', source: 'user' }, [{ title: '<body>' }, { title: '<h1>' }, { title: 'Sənəd iyerarxiyası' }, { title: 'Şərhlər və kodun təşkili' }]), all = Object.values(m.nodes);
    const id = (t: string) => all.find((n) => n.title === t)!.id;
    expect(readInterview('- <body> {strong}\n| <h1> | weak |\nSənəd iyerarxiyası: zəif\n3. Şərhlər və kodun təşkili — orta', all)).toEqual({ strong: [id('<body>')], ok: [id('Şərhlər və kodun təşkili')], weak: [id('<h1>'), id('Sənəd iyerarxiyası')] });
  });
  it('knows a question of the interviewer from a result nobody can use', () => {
    expect(stillAsking('### Sual 1/10 — Sənəd iyerarxiyası\nHTML sənədinin iyerarxiyasını necə qurardın?')).toBe(true);
    expect(stillAsking('- Something else {weak}')).toBe(false);
  });
  it('brings numbered translations back to their texts, also when lines are missing', () => {
    const texts = ['Knife', 'Hold it', 'Slice'], p = translatePrompt({ subject: 'Cooking', from: 'en', to: 'tr', texts });
    expect(p).toContain('3. Slice');
    expect([...readTranslation('Here:\n1. Bıçak\n3) Dilimle\n9. Yok', texts)]).toEqual([['Knife', 'Bıçak'], ['Slice', 'Dilimle']]);
  });
  it('checks what the AI of the site says about an interview', () => {
    expect(judgeAnswer.safeParse({ results: [{ n: 1, verdict: 'weak', feedback: 'x' }, { n: 2, verdict: 'great', feedback: 'y' }] }).data).toEqual({ summary: '', results: [{ n: 1, verdict: 'weak', feedback: 'x' }] });
    expect(judgeAnswer.safeParse({ results: [] }).success).toBe(false);
    expect(questionsAnswer.safeParse({ questions: [{ skill: 0, question: 'q' }] }).success).toBe(false);
  });
});

describe('store', () => {
  const s = () => useStore.getState();
  beforeEach(() => useStore.setState({ maps: {}, progress: {}, events: [], chests: {}, history: [], future: [] }));
  it('a weak skill is due until it is reviewed, and the interview can be taken back', () => {
    const m = map(), a = idOf(m, 'Hold'), b = idOf(m, 'Slice');
    s().addMap(m); s().complete(m.id, a); s().complete(m.id, b);
    s().interviewed(m.id, [a, idOf(m, 'Fry')], [b]);
    expect(reviewDue(s().progress[m.id]![a], Date.now())).toBe(true);
    expect(s().progress[m.id]![b]!.reviews).toBe(1);
    expect(s().progress[m.id]![idOf(m, 'Fry')]?.weakAt).toBeUndefined();
    s().undo();
    expect(s().progress[m.id]![a]!.weakAt).toBeUndefined();
  });
  it('time adds up by day, is kept by undo, by a backup and by a second device', () => {
    const m = map(), a = idOf(m, 'Hold');
    s().addMap(m); s().complete(m.id, a);
    s().addTime(m.id, a, '2026-12-27', 30); s().addTime(m.id, a, '2026-12-27', 15); s().addTime(m.id, a, '2026-12-27', 0);
    s().record(m.id, a, { note: 'my note' });
    s().undo();
    expect(s().progress[m.id]![a]).toMatchObject({ note: 'my note', time: { '2026-12-27': 45 } });
    expect(s().progress[m.id]![a]!.completedAt).toBeUndefined();
    s().redo();
    expect(s().progress[m.id]![a]!.completedAt).toBeGreaterThan(0);
    expect(minutesOf(s().progress[m.id]![a])).toBe(45);
    const back = fromBackup(toBackup(s()))!;
    expect(minutesOf(back.progress[m.id]![a])).toBe(45);
    const other = structuredClone(back); other.progress[m.id]![a]!.time = { '2026-12-27': 20, '2026-12-28': 10 };
    expect(merge(back, other).progress[m.id]![a]!.time).toEqual({ '2026-12-27': 45, '2026-12-28': 10 });
  });
});
