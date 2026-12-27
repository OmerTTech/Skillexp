import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { JudgeAnswer } from '../domain/ai-schema.ts';
import type { Verdict } from '../domain/interview.ts';
import type { SkillMap, SkillNode } from '../domain/types.ts';
import { useT } from '../i18n/index.ts';
import { ask, problemOf, useAi, type AiProblem } from '../lib/api.ts';
import { Icon, Meter } from './bits.tsx';
import { joined, Mic } from './Mic.tsx';
import { NoAi } from './Ways.tsx';

interface Item { id: string; skill: string; question: string; answer: string }
export interface Talk { items: Item[]; at: number; result?: JudgeAnswer; asked: string[] }
export const NEW_TALK: Talk = { items: [], at: 0, asked: [] };
const COUNT = 5;

/** What the judge said, as skills of the map. */
export function verdictOf({ items, result }: Talk): Verdict {
  const out: Verdict = { strong: [], ok: [], weak: [] };
  for (const r of result?.results ?? []) { const x = items[r.n - 1]; if (x && !Object.values(out).some((l: string[]) => l.includes(x.id))) out[r.verdict].push(x.id); }
  return out;
}

/** The interview with the AI of the site. Two requests for all of it: that is quick and does not use up the day. The talk lives outside, so closing the window loses nothing. */
export function SiteInterview({ map, nodes, talk, setTalk, children }: { map: SkillMap; nodes: SkillNode[]; talk: Talk; setTalk: Dispatch<SetStateAction<Talk>>; children: ReactNode }) {
  const { t, name, lang } = useT();
  const ai = useAi(), [busy, setBusy] = useState(false), [problem, setProblem] = useState<AiProblem>(), [listens, setListens] = useState(false);
  const { items, at, result } = talk, item = items[at], base = { lang, map: name(map.title).slice(0, 300), goal: (map.goal ?? '').slice(0, 1000) };
  if (ai && !ai.length) return <NoAi />;
  const run = async (work: () => Promise<void>) => { setBusy(true); setProblem(undefined); try { await work(); } catch (e) { setProblem(problemOf(e)); } setBusy(false); };
  const begin = () => run(async () => {
    const r = await ask('questions', { ...base, skills: nodes.map((n) => name(n.title).slice(0, 300)), count: Math.min(COUNT, nodes.length), avoid: talk.asked.slice(-24), seed: Date.now() });
    const got = r.questions.flatMap((q) => { const n = nodes[q.skill - 1]; return n ? [{ id: n.id, skill: name(n.title), question: q.question, answer: '' }] : []; }).slice(0, COUNT);
    if (!got.length) { setProblem('ai_failed'); return; }
    setTalk((x) => ({ items: got, at: 0, asked: [...x.asked, ...got.map((q) => q.question)] }));
  });
  const judge = () => run(async () => { const r = await ask('judge', { ...base, items: items.map(({ skill, question, answer }) => ({ skill: skill.slice(0, 300), question, answer: answer.trim().slice(0, 4000) })) }); setTalk((x) => ({ ...x, result: r })); });
  const write = (change: (old: string) => string) => setTalk((x) => ({ ...x, items: x.items.map((q, i) => (i === at ? { ...q, answer: change(q.answer) } : q)) }));
  const move = (to: number) => setTalk((x) => ({ ...x, at: to }));
  const alarm = problem && <p role="alert" className="mt-4 text-warn">{t(`ai_${problem}`)}</p>;

  if (!item) return <div><p className="mb-4">{t('siteTalkLead', { n: Math.min(COUNT, nodes.length) })}</p>
    <button type="button" className="key go" disabled={busy || !ai} onClick={() => void begin()}>{t(busy ? 'siteTalkMaking' : 'siteTalkBegin')}</button><p className="mt-3 text-sm text-muted">{t('siteTalkConsent', { name: ai?.join(' / ') ?? '' })}</p>{alarm}</div>;
  if (result) return <div className="flex flex-col gap-4" role="status">
    {result.summary && <p className="text-lg">{result.summary}</p>}
    <ol className="flex flex-col gap-3">{items.map((q, i) => { const r = result.results.find((x) => x.n === i + 1); return <li key={q.id + String(i)} className="rounded-xl bg-bg p-4">
      <p className="flex flex-wrap items-center justify-between gap-2 font-extrabold"><span>{q.skill}</span>{r && <span className={`flex items-center gap-1.5 text-sm ${r.verdict === 'weak' ? 'text-warn' : ''}`}><Icon name={r.verdict === 'weak' ? 'again' : r.verdict === 'strong' ? 'star' : 'check'} size={16} />{t(r.verdict === 'weak' ? 'interviewWeak' : r.verdict === 'strong' ? 'interviewStrong' : 'interviewOk')}</span>}</p>
      <p className="mt-1 text-sm text-muted">{q.question}</p>{r && <p className="mt-2">{r.feedback}</p>}</li>; })}</ol>
    <p className="text-sm text-muted">{t('aiEstimate')}</p>
    <div className="flex flex-wrap gap-3">{children}<button type="button" className="key" onClick={() => setTalk((x) => ({ ...NEW_TALK, asked: x.asked }))}>{t('siteTalkAgain')}</button></div></div>;
  const last = at === items.length - 1, answered = items.filter((q) => q.answer.trim()).length;
  return <div>
    <div className="mb-4 flex items-center gap-4"><div className="flex-1"><Meter value={Math.round(((at + 1) / items.length) * 100)} label={t('progress')} /></div><span className="font-extrabold">{t('siteTalkOf', { a: at + 1, b: items.length })}</span></div>
    <div className="mb-5 rounded-2xl bg-bg p-5"><p className="mb-1.5 text-sm font-extrabold text-accent">{item.skill}</p><p className="text-lg leading-relaxed" aria-live="polite">{item.question}</p></div>
    <label className="block"><span className="mb-1.5 block font-extrabold">{t('siteTalkAnswer')}</span><textarea key={at} rows={5} maxLength={4000} value={item.answer} onChange={(e) => write(() => e.target.value)} /></label>
    <Mic key={at} onAdd={(x) => write((old) => joined(old, x))} onListen={setListens} />
    <div className="mt-5 flex flex-wrap gap-3">
      {at > 0 && <button type="button" className="key" disabled={busy} onClick={() => move(at - 1)}>{t('siteTalkBack')}</button>}
      {last ? <button type="button" className="key go" disabled={busy || listens || !answered} onClick={() => void judge()}>{t(busy ? 'checking' : 'siteTalkCheck')}</button>
        : <button type="button" className={`key ${item.answer.trim() ? 'go' : ''}`} onClick={() => move(at + 1)}>{t(item.answer.trim() ? 'siteTalkNext' : 'siteTalkSkip')}</button>}
    </div>
    {alarm}
  </div>;
}
