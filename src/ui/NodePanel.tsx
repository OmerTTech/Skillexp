import { minutesOf } from '../domain/week.ts';
import { TimerKey } from './Timer.tsx';
import { useState } from 'react';
import { emptyProgress, LEVEL_PASS, type MapEval } from '../domain/progress.ts';
import { ancestorsOf, childrenOf, descendantsOf, sameTitle } from '../domain/tree.ts';
import type { EvidenceKind, SkillMap, SkillNode } from '../domain/types.ts';
import { hoursText, timeText, percent, useT, type Key } from '../i18n/index.ts';
import { researchLinks } from '../lib/research.ts';
import { go } from '../lib/route.ts';
import { play } from '../lib/sound.ts';
import { useStore } from '../store/store.ts';
import { Field, Icon, Meter } from './bits.tsx';
import { ChatBranches, ChatStudy } from './ChatSteps.tsx';
import { NoAi, WayKeys } from './Ways.tsx';
import { WholeBranch } from './WholeBranch.tsx';
import { Avatar } from './Avatar.tsx';
import { useMates } from './Together.tsx';
import type { Assist } from './hooks.ts';

const KINDS: EvidenceKind[] = ['project', 'exam', 'certificate', 'link', 'experience'];

/** Shown where there is a real keyboard. */
const Key = ({ k }: { k: string }) => <kbd aria-hidden className="hidden rounded-md bg-black/15 px-1.5 font-sans text-xs leading-5 opacity-75 [@media(hover:hover)]:inline">{k}</kbd>;
const press = (k: string) => ({ 'data-key': k.toLowerCase(), 'aria-keyshortcuts': k });

export function NodePanel({ map, ev, node, hue, assist, focusId, onFocus, onSelect, onPractice, onClose }: {
  map: SkillMap; ev: MapEval; node: SkillNode; hue: number; assist: Assist; focusId?: string; onFocus?(id: string): void; onSelect(id: string): void; onPractice(): void; onClose(): void;
}) {
  const { t, name, lang } = useT();
  const [noAi, setNoAi] = useState<'grow' | 'study'>(), [learning, setLearning] = useState(false), [chat, setChat] = useState(false), [asking, setAsking] = useState<'complete' | 'known'>(), [lure, setLure] = useState(false);
  const others = useMates(map).filter((m) => m.finished.has(node.id));
  const s = useStore.getState();
  const p = useStore((x) => x.progress[map.id]?.[node.id]) ?? emptyProgress();
  const e = ev.nodes.get(node.id)!;
  const kids = childrenOf(map, node.id);
  const twins = sameTitle(map, node.id);
  const spent = minutesOf(p), done = !!p.completedAt, root = node.id === map.rootId;
  const waits = e.waitsLevel !== undefined ? e.waitsLevel : undefined;
  const growing = assist.busy?.task === 'grow' && assist.busy.id === node.id, studying = assist.busy?.task === 'study' && assist.busy.id === node.id;
  const open = kids.length ? descendantsOf(map, node.id).filter((n) => !s.progress[map.id]?.[n.id]?.completedAt).length : 0;
  const finish = (known: boolean, all = false) => { setAsking(undefined); play(all || kids.length ? 'big' : 'complete'); s.complete(map.id, node.id, known, all); };
  // With open branches below, "finished" can mean two things.
  const claim = (known: boolean) => { if (open) setAsking(known ? 'known' : 'complete'); else finish(known); };
  return (
    <div data-panel data-hue={hue} className="flex flex-col gap-5 p-5">
      <header>
        <div className="flex items-start justify-between gap-2">
          <nav className="flex flex-wrap items-center gap-x-1.5 pt-2 text-sm font-bold text-muted">
            {ancestorsOf(map, node.id).map((a) => <span key={a.id}><button type="button" className="hover:text-ink hover:underline" onClick={() => (onFocus ?? onSelect)(a.id)}>{name(a.title)}</button> <span aria-hidden>›</span></span>)}
          </nav>
          <button type="button" className="key quiet -mr-2" aria-label={t('close')} onClick={onClose}><Icon name="close" /></button>
        </div>
        <h2 className="text-2xl leading-tight">{name(node.title)}</h2>
        <p className="mt-1 text-muted">{[t(`st_${e.status}`), t(`tier_${node.tier}`), name(map.levels[node.level])].join(', ')}</p>
        <div className="mt-3 flex items-center gap-3"><div className="flex-1"><Meter value={e.pct} label={t('progress')} fill="var(--hue)" /></div><strong className="tabular-nums">{percent(lang, e.pct)}</strong>
          <span className="flex text-gold" title={t('crownHelp')} aria-label={t('crowns', { n: e.crowns })} role="img">{[1, 2, 3].map((i) => <span key={i} className={i <= e.crowns ? '' : lure ? 'crown-lure' : 'opacity-25'} style={{ animationDelay: `${(i - e.crowns - 1) * 0.16}s` }}><Icon name="crown" size={20} /></span>)}</span></div>
        {others.length > 0 && <p className="mt-3 flex items-center gap-2 text-sm font-bold text-muted"><span className="flex -space-x-1.5">{others.slice(0, 3).map((m) => <Avatar key={m.handle} name={m.name} size={22} />)}</span>{t('alsoDone', { name: others.map((m) => m.name).join(', ') })}</p>}
      </header>

      <div className="flex flex-col gap-2.5">
        {done ? e.status === 'review' && <button type="button" className="key gold" {...press('R')} onClick={() => { s.review(map.id, node.id); play('complete'); }}>{t('review')}<Key k="R" /></button>
          : e.status !== 'locked' && !root && <button type="button" className="key go" {...press('C')} onClick={() => claim(false)}><Icon name="check" />{t('complete')}<Key k="C" /></button>}
        <div className="grid grid-cols-2 gap-2.5">
          {onFocus && focusId !== node.id && <button type="button" className="key small" {...press('M')} onClick={() => onFocus(node.id)}>{t('center')}<Key k="M" /></button>}
          <button type="button" className="key small" {...press('P')} onClick={() => go('path', map.id, node.id)}>{t('makePath')}<Key k="P" /></button>
          <button type="button" className="key small train" {...press('E')} onClick={onPractice} onPointerEnter={(x) => setLure(x.pointerType === 'mouse')} onPointerLeave={() => setLure(false)} onFocus={(x) => setLure(x.currentTarget.matches(':focus-visible'))} onBlur={() => setLure(false)}>{t('practice')}<Key k="E" /></button>
          {!done && !root && <button type="button" className="key small" {...press('K')} onClick={() => claim(true)}>{t('alreadyKnow')}<Key k="K" /></button>}
          {done && <button type="button" className="key small" {...press('O')} onClick={() => s.reopen(map.id, node.id)}>{t('reopen')}<Key k="O" /></button>}
        </div>
      </div>

      {asking && <WholeBranch title={name(node.title)} count={open} onChoose={(all) => finish(asking === 'known', all)} onClose={() => setAsking(undefined)} />}

      {e.status === 'locked' && <section className="rounded-2xl bg-bg p-4">
        {e.missing.length > 0 && <><h3 className="mb-2">{t('needsFirst')}</h3><div className="flex flex-wrap gap-2">{e.missing.map((id) => map.nodes[id] && <button key={id} type="button" className="key small" onClick={() => onSelect(id)}>{name(map.nodes[id].title)}</button>)}</div></>}
        {waits !== undefined && <div className={e.missing.length ? 'mt-4' : ''}><p className="mb-3">{t('needsLevel', { name: name(map.levels[waits - 1]), n: LEVEL_PASS })}</p>
          <button type="button" className="key small" onClick={() => s.patchMap(map.id, { openLevel: waits })}>{t('openLevel', { name: name(map.levels[waits]) })}</button></div>}
      </section>}

      {!kids.length && !done && !root ? <section><h3 className="mb-2">{t('progress')}</h3>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('progress')}>{([0, 25, 50, 75] as const).map((v, i) => <button key={v} type="button" className="key small" {...press(String(i + 1))} aria-pressed={p.learned === v} onClick={() => { if (v > p.learned) play('step'); s.learn(map.id, node.id, v); }}>{t(`learned${v}`)}<Key k={String(i + 1)} /></button>)}</div>
      </section> : kids.length > 0 && !done && <p className="text-sm text-muted">{t('fromBranches')}</p>}

      {node.summary && <p className="leading-relaxed">{name(node.summary)}</p>}
      {!!node.objectives?.length && <section><h3 className="mb-2">{t('objectives')}</h3><ul className="flex flex-col gap-1.5">{node.objectives.map((o, i) => <li key={i} className="flex gap-2.5"><span className="mt-2.5 size-2 shrink-0 rounded-full bg-(--hue)" />{name(o)}</li>)}</ul></section>}
      {!node.objectives?.length && !root && <section><h3 className="mb-2">{t('explain')}</h3>
        <WayKeys about={t('explain')} site={studying ? t('explaining') : undefined} busy={!!assist.busy} onPrompt={() => setLearning(true)} onSite={() => { if (assist.on) void assist.study(node); else setNoAi('study'); }} />
        {noAi === 'study' && !assist.on && <div className="mt-3"><NoAi /></div>}
        {learning && <ChatStudy map={map} node={node} assist={assist} onClose={() => setLearning(false)} />}</section>}
      {!kids.length && !root && <p><span className="text-muted">{t('effort')}: </span><strong>{hoursText(t, node.hours)}</strong>{spent > 0 && <><br /><span className="text-muted">{t('timeSpent')}: </span><strong>{timeText(t, spent)}</strong></>}</p>}
      {!kids.length && !root && e.status !== 'locked' && <div className="-mt-2 empty:hidden"><TimerKey mapId={map.id} nodeId={node.id} /></div>}

      {twins.length > 0 && <section><h3 className="mb-2">{t('alsoIn')}</h3><div className="flex flex-wrap gap-2">{twins.map((x) => <button key={x.id} type="button" className="key small" onClick={() => onSelect(x.id)}>{ancestorsOf(map, x.id).slice(-1).map((a) => name(a.title))} › {name(x.title)}</button>)}</div></section>}

      <section><h3 className="mb-2">{t('branches')}</h3>
        {kids.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{kids.slice(0, 40).map((k) => <button key={k.id} type="button" className="key small" onClick={() => onSelect(k.id)}>{name(k.title)}{ev.nodes.get(k.id)!.crowns > 0 && <Icon name="check" size={16} />}</button>)}</div>}
        <WayKeys brief={!node.objectives?.length && !root} about={t('chatGrow')} site={growing ? t('growing') : undefined} busy={!!assist.busy} onPrompt={() => setChat(true)} onSite={() => { if (assist.on) void assist.grow(node); else setNoAi('grow'); }} />
        {chat && <ChatBranches map={map} node={node} assist={assist} onClose={() => setChat(false)} />}
        {noAi === 'grow' && !assist.on && <div className="mt-3"><NoAi /></div>}
        {node.leaf && !kids.length && <p className="mt-2 text-sm text-muted">{t('leafNote')}</p>}
        {assist.problem && <p role="alert" className="mt-2 text-warn">{t(`ai_${assist.problem}`)}</p>}
        <AddChild key={node.id} onAdd={(title) => s.grow(map.id, node.id, [{ title, level: node.level }], 'user')} />
      </section>

      {!root && <section><h3 className="mb-2">{t('researchTitle')}</h3><div className="flex flex-wrap gap-2">
        {researchLinks(map.domain, name(map.title), name(node.title)).map((l) => <a key={l.name} className="key small" href={l.url} target="_blank" rel="noreferrer">{l.name}<Icon name="link" size={16} /></a>)}</div></section>}

      <Fold title={t('note')} open={!!p.note}><textarea key={node.id} rows={4} aria-label={t('note')} placeholder={t('noteHint')} defaultValue={p.note ?? ''} onBlur={(x) => { if (x.target.value !== (p.note ?? '')) s.record(map.id, node.id, { note: x.target.value }); }} /></Fold>
      {!root && <Fold title={`${t('proof')}${p.evidence.length ? ` (${p.evidence.length})` : ''}`}><p className="mb-3 text-sm text-muted">{t('proofHint')}</p>
        <ul className="mb-3 flex flex-col gap-2">{p.evidence.map((x) => <li key={x.id} className="flex items-start justify-between gap-2 rounded-xl bg-bg p-3"><span><strong>{t(`ev_${x.kind}`)}</strong><br />{x.text}{x.url && <> <a className="font-bold text-accent underline" href={x.url} target="_blank" rel="noreferrer">{new URL(x.url).hostname}</a></>}</span>
          <button type="button" className="key quiet" aria-label={t('remove')} onClick={() => s.removeEvidence(map.id, node.id, x.id)}><Icon name="trash" size={18} /></button></li>)}</ul>
        <ProofForm onAdd={(k, text, url) => s.addEvidence(map.id, node.id, { kind: k, text, ...(url ? { url } : {}) })} />
        <Field label={t('selfLevel')}><select value={p.selfLevel ?? 0} onChange={(x) => s.record(map.id, node.id, { selfLevel: Number(x.target.value) })}>{[0, 1, 2, 3, 4, 5, 6].map((i) => <option key={i} value={i}>{t(`self${i}` as Key)}</option>)}</select></Field>
      </Fold>}
      {!root && <Fold title={t('edit')}><Field label={t('rename')}><input key={`${node.id}${lang}`} maxLength={90} defaultValue={name(node.title)} onBlur={(x) => { const v = x.target.value.trim(); if (v && v !== name(node.title)) s.patchNode(map.id, node.id, { title: typeof node.title === 'string' && lang === map.lang ? v : { ...(typeof node.title === 'string' ? { [map.lang]: node.title } : node.title), [lang]: v } }); }} /></Field>
        <button type="button" className="key small mt-3 text-warn" onClick={() => { onClose(); s.removeNode(map.id, node.id); }}><Icon name="trash" size={18} />{t('removeSkill')}</button></Fold>}
    </div>
  );
}

const Fold = ({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) => (
  <details open={open} className="border-t-2 border-line pt-3"><summary className="py-1 font-extrabold">{title}</summary><div className="pt-3">{children}</div></details>
);
function AddChild({ onAdd }: { onAdd(title: string): void }) {
  const { t } = useT();
  const [v, set] = useState('');
  return <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); set(''); } }}>
    <input value={v} maxLength={90} onChange={(e) => set(e.target.value)} placeholder={t('childName')} aria-label={t('childName')} /><button className="key small" aria-label={t('addChild')}><Icon name="plus" size={20} /></button></form>;
}
function ProofForm({ onAdd }: { onAdd(kind: EvidenceKind, text: string, url?: string): void }) {
  const { t } = useT();
  const [kind, setKind] = useState<EvidenceKind>('project'), [text, setText] = useState(''), [url, setUrl] = useState('');
  return <form className="mb-5 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; const safe = /^https?:\/\//i.test(url.trim()) && URL.canParse(url.trim()) ? url.trim() : undefined; onAdd(kind, text.trim(), safe); setText(''); setUrl(''); }}>
    <select aria-label={t('proof')} value={kind} onChange={(e) => setKind(e.target.value as EvidenceKind)}>{KINDS.map((k) => <option key={k} value={k}>{t(`ev_${k}`)}</option>)}</select>
    <input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder={t('proofText')} aria-label={t('proofText')} />
    <input value={url} type="url" maxLength={500} onChange={(e) => setUrl(e.target.value)} placeholder={t('proofUrl')} aria-label={t('proofUrl')} />
    <button className="key small" disabled={!text.trim()}>{t('addProof')}</button></form>;
}
