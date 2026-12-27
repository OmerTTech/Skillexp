import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReviewAnswer } from '../domain/ai-schema.ts';
import { PARTS, PART_KEYS, ranking, taskKey, type Place, type Rival } from '../domain/tries.ts';
import type { Practice, SkillMap, SkillNode, Try } from '../domain/types.ts';
import { useT, type Key } from '../i18n/index.ts';
import { ask, problemOf, useAi, type AiProblem } from '../lib/api.ts';
import { play } from '../lib/sound.ts';
import { useStore } from '../store/store.ts';
import { rivalsOf, saveVerdict, syncTogether } from '../sync/together.ts';
import { reviewPrompt } from '../domain/chat-prompt.ts';
import { Avatar } from './Avatar.tsx';
import { Dialog, Icon, Meter } from './bits.tsx';
import { ChatSteps } from './ChatSteps.tsx';
import { joined, Mic } from './Mic.tsx';
import { useMates, useShared } from './Together.tsx';
import { NoAi, WayKeys } from './Ways.tsx';

interface Task { key: string; title: string; detail: string; criteria: string[] }
/** Closing the window by accident must not cost a long answer. Kept until the page is closed. */
const drafts = new Map<string, string>();

/** Written tasks first, then three study methods that suit any subject: recall, explain, make. */
export function PracticeDialog({ map, node, onClose }: { map: SkillMap; node: SkillNode; onClose(): void }) {
  const { t, name } = useT(), title = name(node.title);
  const tasks = useMemo((): Task[] => {
    const own = (node.practices ?? []).map((p: Practice) => ({ key: taskKey(map, p), title: name(p.title), detail: name(p.detail), criteria: p.criteria.map(name) }));
    const general = (['recall', 'explain', 'make'] as const).map((k) => ({ key: k, title: t(`gen_${k}`), detail: t(`gen_${k}_d` as Key, { name: title }), criteria: [t(`gen_${k}_c1` as Key), t(`gen_${k}_c2` as Key)] }));
    return [...own, ...general];
  }, [map, node.practices, name, t, title]);
  const [at, setAt] = useState(0), task = tasks[at % tasks.length]!;
  const [rivals, setRivals] = useState<(Rival & { task: string })[]>([]);
  const shared = useShared(map), mates = useMates(map).length;
  const load = async () => { try {
    const news = await rivalsOf(map, node.id);
    // A verdict that is still on its way to the cloud is kept as long as the answer it is about is the same.
    setRivals((old) => news.map((r) => (r.verdict ? r : { ...r, verdict: old.find((o) => o.handle === r.handle && o.task === r.task && o.at === r.at)?.verdict })));
  } catch (e) { console.warn('[together]', (e as Error).message); } };
  useEffect(() => { if (shared) void load(); /* The map itself changes with every step. */ // eslint-disable-next-line
  }, [shared, node.id]);
  return (
    <Dialog title={t('practiceTitle', { name: title })} onClose={onClose}>
      <p className="mb-5 text-muted">{t('practiceLead')}</p>
      <div className="mb-5 rounded-2xl bg-bg p-5">
        <div className="mb-2 flex items-center justify-between gap-3"><h3 className="text-lg">{task.title}</h3>
          <button type="button" className="key quiet" onClick={() => setAt(at + 1)}>{t('otherTask')}</button></div>
        <p className="text-lg leading-relaxed">{task.detail}</p>
      </div>
      <Exam key={task.key} map={map} node={node} title={title} task={task} rivals={rivals.filter((r) => r.task === task.key)} board={shared && mates > 0}
        onVerdict={(r, verdict) => setRivals((all) => all.map((x) => (x.handle === r.handle && x.task === task.key && x.at === r.at ? { ...x, verdict } : x)))} onScored={load} />
      <div className="flex flex-wrap gap-3">
        <button type="button" className="key go" onClick={() => { useStore.getState().practice(map.id, node.id); play('complete'); onClose(); }}>{t('practiceDone')}</button>
      </div>
    </Dialog>
  );
}

function Exam({ map, node, title, task, rivals, board, onVerdict, onScored }: {
  map: SkillMap; node: SkillNode; title: string; task: Task; rivals: Rival[]; board: boolean; onVerdict(r: Rival, v: { wins: boolean; reason: string }): void; onScored(): Promise<void>;
}) {
  const { t, name, lang } = useT(), draft = `${map.id} ${node.id} ${task.key}`, field = useId();
  const mine = useStore((s) => s.progress[map.id]?.[node.id]?.tries?.[task.key]);
  const [answer, set] = useState(() => drafts.get(draft) ?? ''), [result, setResult] = useState<ReviewAnswer & { record: boolean }>();
  const [problem, setProblem] = useState<AiProblem>(), [busy, setBusy] = useState(false), [asks, setAsks] = useState<'prompt' | 'off'>(), [listens, setListens] = useState(false);
  const [open, setOpen] = useState<string[]>([]), [hinting, setHinting] = useState<'busy' | 'on'>();
  const ai = !!useAi()?.length, ready = answer.trim().length >= 2;
  const setAnswer = (f: (old: string) => string) => set((old) => { const next = f(old); drafts.set(draft, next); return next; });
  const about = { lang, node: title.slice(0, 300), task: task.detail.slice(0, 1500), criteria: task.criteria.slice(0, 8).map((c) => c.slice(0, 300)) };

  const check = async () => {
    const said = answer.slice(0, 12_000), before = mine?.best?.score;
    setBusy(true); setProblem(undefined); setAsks(undefined);
    try {
      const r = await ask('review', { ...about, answer: said }), record = before !== undefined && r.score > before;
      useStore.getState().tried(map.id, node.id, task.key, r.score, said);
      setResult({ ...r, record }); play(record || r.score === 100 ? 'big' : 'step');
      if (board) void syncTogether().then(onScored).catch((e: Error) => console.warn('[together]', e.message));
    } catch (e) { setProblem(problemOf(e)); }
    setBusy(false);
  };
  const hint = async () => {
    if (hinting === 'on') { setHinting(undefined); return; }
    if (!mine?.hint) {
      if (!ai) { setAsks('off'); return; }
      setHinting('busy'); setProblem(undefined);
      try { useStore.getState().hinted(map.id, node.id, task.key, (await ask('hint', about)).words); } catch (e) { setProblem(problemOf(e)); setHinting(undefined); return; }
    }
    setHinting('on');
  };

  const places = board ? ranking(mine?.best, rivals) : [], flip = (who: string) => setOpen((o) => (o.includes(who) ? o.filter((x) => x !== who) : [...o, who]));
  const now = result?.score ?? mine?.last?.score;
  // The better answer stands higher, and the field for the new one is always the last.
  const shown: { id: string; who: string; best: Try }[] = board ? places.filter((p) => open.includes(p.who?.handle ?? '')).map((p) => ({ id: p.who?.handle ?? '', who: p.who?.name ?? t('me'), best: p.best }))
    : mine?.best && open.includes('') ? [{ id: '', who: t('me'), best: mine.best }] : [];
  return <>
    <div className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line">
      <div className="bg-bg p-4"><p className="text-sm font-extrabold text-muted">{t('halfBest')}</p><Score n={mine?.best?.score} gold />
        {!board && mine?.best && <Eye on={open.includes('')} who={t('me')} onClick={() => flip('')} />}</div>
      <div className="bg-bg p-4"><p className="text-sm font-extrabold text-muted">{t('halfNow')}</p><Score n={now} />{result?.record && <p className="text-sm font-extrabold text-gold" role="status">{t('newBest')}</p>}</div>
    </div>

    {board && <section className="mb-5"><h3>{t('board')}</h3><p className="mb-3 text-sm text-muted">{t(places.some((p) => !p.me) ? 'boardWhy' : 'boardEmpty')}</p>
      <ol className="flex flex-col gap-2">{places.map((p) => <li key={p.who?.handle ?? ''} className={`rounded-2xl border-2 p-3 ${p.me ? 'border-accent' : 'border-line'}`}>
        <div className="flex items-center gap-3"><strong className={`w-7 shrink-0 text-center text-lg tabular-nums ${p.place === 1 ? 'text-gold' : 'text-muted'}`}>#{p.place}</strong><Avatar name={p.who?.name ?? t('me')} size={34} />
          <strong className="min-w-0 flex-1 truncate">{p.who?.name ?? t('me')}</strong><span className="shrink-0 font-black tabular-nums">{p.best.score}/100</span><Eye brief on={open.includes(p.who?.handle ?? '')} who={p.who?.name ?? t('me')} onClick={() => flip(p.who?.handle ?? '')} /></div>
        {p.tied && p.who && mine?.best && <Tie p={p} who={p.who} mine={mine.best} ai={ai} about={about} save={(r, v) => { onVerdict(r, v); void saveVerdict(map, node.id, task.key, r, mine.best!.at, v.wins, v.reason).catch((e: Error) => console.warn('[together]', e.message)); }} />}
      </li>)}</ol></section>}

    {shown.map((x) => <label key={x.id} className="mb-3 block"><span className="mb-1.5 flex justify-between gap-3 font-extrabold"><span>{t('answerOf', { name: x.who })}</span><span className="tabular-nums text-muted">{x.best.score}/100</span></span><textarea rows={4} readOnly value={x.best.answer} className="!bg-high" /></label>)}

    <label htmlFor={field} className="mb-1.5 block font-extrabold">{shown.length ? t('nowAnswer') : t('yourAnswer')}</label>
    <textarea id={field} rows={5} value={answer} maxLength={12_000} onChange={(e) => setAnswer(() => e.target.value)} />
    <div className="mb-5 mt-2 flex flex-wrap items-start gap-x-3 gap-y-2"><button type="button" className="key small" disabled={hinting === 'busy'} aria-expanded={hinting === 'on'} onClick={() => void hint()}><Icon name={hinting === 'on' ? 'eye' : 'eyeOff'} size={18} />{t(hinting === 'busy' ? 'hintBusy' : hinting === 'on' ? 'hintHide' : 'hintShow')}</button>
      <Mic onAdd={(x) => setAnswer((old) => joined(old, x))} onListen={setListens} /></div>
    {hinting === 'on' && mine?.hint && <div className="-mt-2 mb-5 rounded-2xl bg-bg p-4"><ol className="flex flex-wrap items-center gap-2">{mine.hint.map((w, i) => <li key={w} className="flex items-center gap-2">{i > 0 && <span aria-hidden className="text-muted">→</span>}<strong className="rounded-lg bg-high px-2.5 py-1">{w}</strong></li>)}</ol><p className="mt-2.5 text-sm text-muted">{t('hintNote')}</p></div>}

    <section className="mb-5"><h3 className="mb-1">{t('checkAi')}</h3><p className="mb-3 text-sm text-muted">{t('marksNote')}</p>
      {ready ? <WayKeys site={busy ? t('checking') : undefined} first="site" about={t('checkAi')} busy={busy || listens} onPrompt={() => setAsks(asks === 'prompt' ? undefined : 'prompt')} onSite={() => { if (ai) void check(); else setAsks('off'); }} /> : <p className="text-sm text-muted">{t('checkFirst')}</p>}
      {asks === 'off' && !ai && <div className="mt-3"><NoAi /></div>}
      {ready && asks === 'prompt' && <div className="mt-5"><ChatSteps about={t('reviewStep1')} talk={[t('reviewStep2')]} prompt={() => reviewPrompt({ map: name(map.title), node: title, task: task.detail, criteria: task.criteria, answer, lang })} /></div>}</section>
    {problem && <p role="alert" className="mb-4 text-warn">{t(`ai_${problem}`)}</p>}
    {result && <Marks r={result} />}
  </>;
}

const Score = ({ n, gold }: { n: number | undefined; gold?: boolean }) => { const { t } = useT(); return n === undefined ? <p className="py-1 text-muted">{t('halfNone')}</p> : <p className={`text-3xl font-black tabular-nums ${gold ? 'text-gold' : ''}`}>{n}<span className="text-base text-muted">/100</span></p>; };
function Eye({ on, who, brief, onClick }: { on: boolean; who: string; brief?: boolean; onClick(): void }) {
  const { t } = useT(), text = t(on ? 'hideAnswer' : 'seeAnswer');
  return <button type="button" className={`key small shrink-0 ${brief ? '!px-2.5' : 'mt-2'}`} aria-pressed={on} aria-label={`${text}: ${who}`} title={text} onClick={onClick}><Icon name={on ? 'eye' : 'eyeOff'} size={18} />{!brief && text}</button>;
}

/** Two answers with the same score: the AI decides once which one is better and why, and both friends see the same verdict. */
function Tie({ p, who, mine, ai, about, save }: { p: Place; who: Rival; mine: Try; ai: boolean; about: { lang: string; node: string; task: string; criteria: string[] }; save(r: Rival, v: { wins: boolean; reason: string }): void }) {
  const { t } = useT(), same = mine.answer.trim() === who.answer.trim();
  const [state, setState] = useState<'busy' | 'failed'>(), asked = useRef('');
  const compare = async () => {
    setState('busy');
    // The same order for both friends, so that both would ask the same question.
    const first = mine.at < who.at;
    try { const r = await ask('compare', { ...about, one: first ? mine.answer : who.answer, two: first ? who.answer : mine.answer }); save(who, { wins: (r.winner === 1) === first, reason: r.reason }); setState(undefined); } catch { setState('failed'); }
  };
  useEffect(() => {
    const pair = `${mine.at} ${who.at}`;
    if (who.verdict || same || !ai || asked.current === pair) return;
    asked.current = pair; void compare(); // eslint-disable-next-line
  }, [who.verdict, same, ai, mine.at, who.at]);
  const v = who.verdict;
  return <div className="mt-2 pl-10 text-sm" role="status" data-place={p.place}>
    {v ? <><strong className="block">{v.wins ? t('tieWin') : t('tieLose', { name: who.name })}</strong><span className="text-muted">{v.reason}</span></>
      : same ? <span className="text-muted">{t('tieSame')}</span>
      : state === 'busy' ? <span className="text-muted">{t('tieWait')}</span>
      : <span className="flex flex-wrap items-center gap-2 text-muted">{t('tieOpen')}{ai && <button type="button" className="key quiet !min-h-0 !p-0 text-sm" onClick={() => void compare()}>{t('tieCompare')}</button>}</span>}
  </div>;
}

/** Every point that is missing from 100 has its reason beside it. */
function Marks({ r }: { r: ReviewAnswer }) {
  const { t } = useT();
  return <div className="mb-5 rounded-2xl bg-bg p-5" role="status"><p className="text-3xl font-black tabular-nums">{r.score}<span className="text-base text-muted">/100</span></p>
    <div className="my-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">{PART_KEYS.map((k) => <div key={k}><p className="flex justify-between text-sm font-extrabold"><span>{t(`part_${k}`)}</span><span className="tabular-nums">{r.parts[k]}/{PARTS[k]}</span></p><Meter value={Math.round((r.parts[k] / PARTS[k]) * 100)} label={t(`part_${k}`)} /></div>)}</div>
    <p>{r.feedback}</p>
    <h4 className="mb-2 mt-4 font-extrabold">{t(r.losses.length ? 'lost' : 'lostNone')}</h4>
    {r.losses.length > 0 && <ul className="flex flex-col gap-2">{r.losses.map((l, i) => <li key={i} className="flex gap-3"><strong className="w-9 shrink-0 text-right tabular-nums text-warn">−{l.points}</strong><span>{l.what} <span className="text-sm text-muted">({t(`part_${l.part}`)})</span></span></li>)}</ul>}
    <p className="mt-4 text-sm text-muted">{t('aiEstimate')}</p></div>;
}
