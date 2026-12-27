import { useMemo, useState } from 'react';
import type { ReviewAnswer } from '../domain/ai-schema.ts';
import type { Practice, SkillMap, SkillNode } from '../domain/types.ts';
import { useT, type Key } from '../i18n/index.ts';
import { ask, problemOf, useAi, type AiProblem } from '../lib/api.ts';
import { play } from '../lib/sound.ts';
import { useStore } from '../store/store.ts';
import { reviewPrompt } from '../domain/chat-prompt.ts';
import { Dialog } from './bits.tsx';
import { ChatSteps } from './ChatSteps.tsx';
import { joined, Mic } from './Mic.tsx';
import { NoAi, WayKeys } from './Ways.tsx';

/** Written tasks first, then three study methods that suit any subject: recall, explain, make. */
export function PracticeDialog({ map, node, onClose }: { map: SkillMap; node: SkillNode; onClose(): void }) {
  const { t, name, lang } = useT();
  const title = name(node.title);
  const tasks = useMemo(() => {
    const own = (node.practices ?? []).map((p: Practice) => ({ title: name(p.title), detail: name(p.detail), criteria: p.criteria.map(name) }));
    const general = (['recall', 'explain', 'make'] as const).map((k) => ({ title: t(`gen_${k}`), detail: t(`gen_${k}_d` as Key, { name: title }), criteria: [t(`gen_${k}_c1` as Key), t(`gen_${k}_c2` as Key)] }));
    return [...own, ...general];
  }, [node.practices, name, t, title]);
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState('');
  const [ticks, setTicks] = useState<number[]>([]);
  const [result, setResult] = useState<ReviewAnswer>();
  const [problem, setProblem] = useState<AiProblem>();
  const [busy, setBusy] = useState(false);
  const ai = !!useAi()?.length, [asks, setAsks] = useState<'prompt' | 'off'>(), [listens, setListens] = useState(false), ready = answer.trim().length >= 5;
  const task = tasks[at % tasks.length]!;
  const check = async () => {
    setBusy(true); setProblem(undefined);
    try { setResult(await ask('review', { lang, node: title.slice(0, 300), task: task.detail, criteria: task.criteria.map((c) => c.slice(0, 300)), answer: answer.slice(0, 12_000) })); } catch (e) { setProblem(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Dialog title={t('practiceTitle', { name: title })} onClose={onClose}>
      <p className="mb-5 text-muted">{t('practiceLead')}</p>
      <div className="mb-5 rounded-2xl bg-bg p-5">
        <div className="mb-2 flex items-center justify-between gap-3"><h3 className="text-lg">{task.title}</h3>
          <button type="button" className="key quiet" onClick={() => { setAt(at + 1); setTicks([]); setResult(undefined); }}>{t('otherTask')}</button></div>
        <p className="text-lg leading-relaxed">{task.detail}</p>
      </div>
      <label className="mb-5 block"><span className="mb-1.5 block font-extrabold">{t('yourAnswer')}</span><textarea rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>
      <div className="-mt-3 mb-5"><Mic onAdd={(x) => setAnswer((old) => joined(old, x))} onListen={setListens} /></div>
      <section className="mb-5"><h3 className="mb-2">{t('checkAi')}</h3>
        {ready ? <WayKeys about={t('checkAi')} site={busy ? t('checking') : undefined} busy={busy || listens} onPrompt={() => setAsks(asks === 'prompt' ? undefined : 'prompt')} onSite={() => { if (ai) { setAsks(undefined); void check(); } else setAsks('off'); }} /> : <p className="text-sm text-muted">{t('checkFirst')}</p>}
        {ready && asks === 'off' && !ai && <div className="mt-3"><NoAi /></div>}
        {ready && asks === 'prompt' && <div className="mt-5"><ChatSteps about={t('reviewStep1')} talk={[t('reviewStep2')]} prompt={() => reviewPrompt({ map: name(map.title), node: title, task: task.detail, criteria: task.criteria, answer, lang })} /></div>}</section>
      {task.criteria.length > 0 && <fieldset className="mb-5"><legend className="mb-2 font-extrabold">{t('selfCheck')}</legend>
        {task.criteria.map((c, i) => <label key={c} className="flex items-center gap-3 py-1.5"><input type="checkbox" checked={ticks.includes(i)} onChange={() => setTicks(ticks.includes(i) ? ticks.filter((x) => x !== i) : [...ticks, i])} />{c}</label>)}</fieldset>}
      {result && <div className="mb-5 rounded-2xl bg-bg p-5" role="status"><p className="mb-1 font-extrabold">{t('aiSays', { n: Math.round(result.score) })}</p><p>{result.feedback}</p>
        {result.missing.length > 0 && <><p className="mt-3 font-extrabold">{t('missing')}</p><ul className="list-disc pl-5">{result.missing.map((m) => <li key={m}>{m}</li>)}</ul></>}<p className="mt-3 text-sm text-muted">{t('aiEstimate')}</p></div>}
      {problem && <p role="alert" className="mb-4 text-warn">{t(`ai_${problem}`)}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="key go" onClick={() => { useStore.getState().practice(map.id, node.id); play('complete'); onClose(); }}>{t('practiceDone')}</button>
      </div>
    </Dialog>
  );
}
