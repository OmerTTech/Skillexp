import { useMemo, useRef, useState } from 'react';
import { fromLibrary, LIBRARY } from '../data/library.ts';
import { chatPrompt, timeText as timeLine, type Size } from '../domain/chat-prompt.ts';
import { parseOutline, readHead } from '../domain/outline.ts';
import { createMap, LEVEL_SETS, parseLevels, tx, type Proposal } from '../domain/tree.ts';
import { ALL_LANGS } from '../domain/languages.ts';
import { otherLang } from '../domain/text-shape.ts';
import type { Lang, MapLang, Text } from '../domain/types.ts';
import { LANGS, numberText, useT } from '../i18n/index.ts';
import { ask, HOSTED, problemOf, useAi, useAiDoor } from '../lib/api.ts';
import { DocError, MAX_FILES, readDocument, type DocProblem } from '../lib/docs.ts';
import { keepStorage } from '../lib/device.ts';
import { go } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { Choice, Field, Icon } from './bits.tsx';
import { ChatSteps, count } from './ChatSteps.tsx';
import { Flag } from './Lang.tsx';
import { MapCheck } from './MapCheck.tsx';
import { joined, Mic } from './Mic.tsx';
import { useWay, Ways } from './Ways.tsx';
import { budget } from '../domain/quality.ts';
import { dayKey } from '../domain/week.ts';

type LevelMode = 'auto' | 'general' | 'cefr' | 'custom';
interface Doc { id: number; name: string; text?: string; problem?: DocProblem }
let docId = 0;

/** Whatever was pasted, the page must stay usable. */
const read = (text: string): Proposal[] => { try { return parseOutline(text); } catch (e) { console.error(e); return []; } };

const MORE = ['Русский', 'Deutsch', 'Français', 'Español', 'Italiano', 'Português', 'Українська', 'ქართული', 'العربية', 'فارسی', '中文', '日本語', '한국어'];

export function NewMap({ first }: { first: boolean }) {
  const { t, name, lang } = useT();
  const ai = useAi(), door = useAiDoor();
  const [subject, setSubject] = useState(''), [goal, setGoal] = useState(''), [known, setKnown] = useState(''), [outline, setOutline] = useState(''), [weekly, setWeekly] = useState(''), [due, setDue] = useState('');
  const [size, setSize] = useState<Size>('auto'), head = useMemo(() => readHead(outline), [outline]);
  const [mode, setMode] = useState<LevelMode>('auto'), [custom, setCustom] = useState('');
  const [docs, setDocs] = useState<Doc[]>([]), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [picked, setPicked] = useState<Lang[]>(), [other, setOther] = useState<string>(), [way, setWay] = useWay();
  const file = useRef<HTMLInputElement>(null);
  const on = !!ai?.length, service = ai?.join(' / ') ?? '';
  const ready = useMemo(() => LIBRARY.find((e) => subject.trim().length > 2 && e.match.test(subject)), [subject]);
  const texts = docs.flatMap((d) => (d.text ? [d.text] : []));
  const levels: Text[] = mode === 'custom' ? parseLevels(custom) : mode === 'cefr' ? LEVEL_SETS.cefr : mode === 'general' ? LEVEL_SETS.general : [];
  // The map is written in the language on screen, or in the first chosen one, and then translated into the others.
  // Any other language stands alone: the whole map is written in it and stays in it.
  const siteOne = ALL_LANGS.find((l) => LANGS[l].toLowerCase() === other?.trim().toLowerCase()), typed = otherLang.safeParse(other ?? ''), alone = siteOne ?? (typed.success ? typed.data : undefined);
  const langs = picked ?? [lang], writes: MapLang = alone ?? (langs.includes(lang) ? lang : langs[0]!), chosen = alone ? {} : picked ? { langs, ...(langs.includes(lang) ? {} : { keep: [lang] }) } : {};
  const perWeek = Math.min(80, Math.max(0, Math.round(Number(weekly) || 0))) || undefined, until = /^\d{4}-\d\d-\d\d$/.test(due) ? due : undefined, hours = budget(perWeek, until);
  const extra = { goal: goal.trim(), known: known.trim() }, times = { ...(perWeek ? { weeklyHours: perWeek } : {}), ...(until ? { due: until } : {}) };
  const pickLang = (l: Lang) => { if (other !== undefined || !on) { setOther(undefined); setPicked([l]); return; } const next = langs.includes(l) ? langs.filter((x) => x !== l) : ALL_LANGS.filter((x) => x === l || langs.includes(x)); if (next.length) setPicked(next); };
  const finish = (map: ReturnType<typeof createMap>) => { useStore.getState().addMap(map); keepStorage(); go('map', map.id); };

  const pick = async (list: FileList | null) => {
    if (!list) return;
    for (const f of [...list].slice(0, MAX_FILES - docs.length)) {
      const id = ++docId;
      setDocs((d) => [...d, { id, name: f.name }]);
      let got: Partial<Doc>;
      try { got = { text: await readDocument(f) }; } catch (e) { got = { problem: e instanceof DocError ? e.problem : 'broken' }; }
      setDocs((d) => d.map((x) => (x.id === id ? { ...x, ...got } : x)));
      if (!subject) setSubject((s) => s || f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90));
    }
    if (file.current) file.current.value = '';
  };
  const withAi = async () => {
    setBusy(true); setError('');
    try {
      const share = consent ? texts : [];
      const r = await ask('map', { title: subject.trim(), ...extra, levels: levels.map((l) => tx(l, writes)), lang: writes, material: [...share, outline].filter((x) => x.trim()).join('\n\n---\n\n').slice(0, 200_000) });
      finish(createMap({ title: r.title || subject.trim(), domain: r.domain, levels: levels.length ? levels : r.levels, lang: writes, source: share.length ? 'document' : 'ai', ...extra, ...times, ...chosen }, r.nodes));
    } catch (e) { setError(t(`ai_${problemOf(e)}`)); }
    setBusy(false);
  };
  const request = () => chatPrompt({ subject: subject.trim() || (head.title ?? ''), ...extra, levels: levels.map((l) => tx(l, writes)), lang: writes, size, time: timeLine(perWeek, until, hours) });
  const parts = useMemo(() => [...docs.map((d) => ({ title: d.name.replace(/\.[^.]+$/, ''), text: d.text ?? '' })), { title: t('outline'), text: outline }]
    .map((x) => ({ title: x.title, children: read(x.text) })).filter((p) => p.children.length), [docs, outline, t]);
  const found = useMemo(() => parts.reduce((s, p) => s + count(p.children), 0), [parts]);
  const part = useMemo(() => { const n = outline.trim() ? count(parts.at(-1)?.children ?? []) : 0; return n && head.plan ? { n, all: head.plan.reduce((s, b) => s + b.n, 0) } : undefined; }, [parts, outline, head]);
  const fromTopics = () => {
    if (!parts.length) { setError(t('noStructure')); return; }
    // Several files stay separate branches; one file is the map itself.
    const list = parts.length === 1 ? parts[0]!.children : parts;
    try { finish(createMap({ title: subject.trim() || head.title || t('newMap'), levels: levels.length ? levels : head.levels ?? [], lang: writes, source: texts.length ? 'document' : head.title ? 'ai' : 'user', ...extra, ...times, ...chosen }, list)); } catch { setError(t('noStructure')); }
  };
  const langMissing = other !== undefined && !alone;
  const listed = outline.trim().length > 0 && found > 4;
  // A map that a chat has finished, or a very long list: the AI of the site would only make a small one of it, and run out of time.
  const whole = listed && (!!head.title || found > 150);
  const material = texts.length > 0 || outline.trim().length > 0, needsConsent = on && texts.length > 0 && !consent;
  // A course file is read by the site, so its AI stays at hand there whichever way is chosen.
  const siteAi = on && !whole && (way === 'site' || texts.length > 0);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <h1 className="text-4xl leading-tight sm:text-5xl">{first ? t('welcome') : t('newMap')}</h1>
      <p className="mb-8 mt-2 max-w-2xl text-lg text-muted">{t('welcomeLead')}</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); if (whole) { if (!langMissing) fromTopics(); return; } if (!busy && subject.trim() && siteAi && !needsConsent && !langMissing) void withAi(); }}>
          <div><Field label={t('subject')}><input className="!py-4 text-xl font-bold" value={subject} maxLength={200} autoFocus onChange={(e) => setSubject(e.target.value)} placeholder={t('subjectHint')} /></Field>
            {ready && <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-raise px-4 py-3"><span className="flex-1">{t('readyMatch', { name: name(ready.title) })}</span><button type="button" className="key small go" onClick={() => finish(fromLibrary(ready.id, lang, extra))}>{t('useIt')}</button></div>}</div>
          <Field label={t('goal')}><input value={goal} maxLength={500} onChange={(e) => setGoal(e.target.value)} placeholder={t('goalHint')} /></Field>
          <Field label={t('known')}><textarea rows={3} value={known} maxLength={3000} onChange={(e) => setKnown(e.target.value)} placeholder={t('knownHint')} /></Field>
          <div className="-mt-4"><Mic onAdd={(x) => setKnown((old) => joined(old, x).slice(0, 3000))} /></div>
          <div className="grid gap-4 sm:grid-cols-2"><Field label={t('weeklyAsk')}><input type="number" inputMode="numeric" min={1} max={80} value={weekly} onChange={(e) => setWeekly(e.target.value)} /></Field>
            <Field label={t('dueAsk')}><input type="date" min={dayKey()} value={due} onChange={(e) => setDue(e.target.value)} /></Field></div>
          <div><p className="mb-2 font-extrabold">{t('levels')}</p><Choice<LevelMode> label={t('levels')} value={mode} onChange={setMode} options={[['auto', t('levelsAuto')], ['general', t('levelsGeneral')], ['cefr', t('levelsCefr')], ['custom', t('levelsCustom')]]} />
            {mode === 'custom' && <input className="mt-3" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={t('levelsCustomHint')} aria-label={t('levelsCustom')} />}</div>
          <div role="group" aria-label={t('mapLangs')}><p className="font-extrabold">{t('mapLangs')}</p>{on && <p className="text-sm text-muted">{t('mapLangsHint')}</p>}
            <div className="mt-3 flex flex-wrap gap-2">{ALL_LANGS.map((l) => <button key={l} type="button" className="key small" aria-pressed={other === undefined && langs.includes(l)} onClick={() => pickLang(l)}><Flag lang={l} />{LANGS[l]}{other === undefined && langs.includes(l) && <Icon name="check" size={16} />}</button>)}
              {on && <button type="button" className="key small" aria-pressed={other === undefined && langs.length === ALL_LANGS.length} onClick={() => { setOther(undefined); setPicked(other === undefined && langs.length === ALL_LANGS.length ? [lang] : ALL_LANGS); }}>{t('allLangs')}</button>}
              <button type="button" className="key small" aria-pressed={other !== undefined} aria-expanded={other !== undefined} onClick={() => setOther(other === undefined ? '' : undefined)}><Icon name="plus" size={16} />{t('otherLang')}</button></div>
            {other !== undefined && <div className="mt-3"><input autoFocus list="more-langs" maxLength={40} value={other} onChange={(e) => setOther(e.target.value)} placeholder={t('otherLangHint')} aria-label={t('otherLang')} aria-describedby="other-lang-note" />
              <datalist id="more-langs">{MORE.map((l) => <option key={l} value={l} />)}</datalist><p id="other-lang-note" className="mt-1.5 text-sm text-muted">{t(other.trim() && !alone ? 'otherLangBad' : 'otherLangNote')}</p></div>}</div>
          <div><p className="mb-1 font-extrabold">{t('files')}</p><p className="mb-3 text-sm text-muted">{t('filesHint')}</p>
            <input ref={file} type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden" data-testid="files" onChange={(e) => void pick(e.target.files)} />
            <button type="button" className="key small" onClick={() => file.current?.click()}><Icon name="file" size={18} />{t('chooseFiles')}</button>
            <ul className="mt-3 flex flex-col gap-2">{docs.map((d) => <li key={d.id} className="flex items-center gap-3 rounded-xl bg-raise px-4 py-2.5"><span className="min-w-0 flex-1"><strong className="block truncate">{d.name}</strong><span className={`text-sm ${d.problem ? 'text-warn' : 'text-muted'}`}>{d.problem ? t(`doc_${d.problem}`) : d.text ? t('charsRead', { n: numberText(lang, d.text.length) }) : t('readingFile')}</span></span>
              <button type="button" className="key quiet" aria-label={`${t('remove')}: ${d.name}`} onClick={() => setDocs(docs.filter((x) => x.id !== d.id))}><Icon name="close" size={18} /></button></li>)}</ul></div>
          <section className="rounded-2xl bg-raise p-4 sm:p-5"><h2 className="mb-4 text-xl">{t('wayMap')}</h2><Ways value={way} onChange={setWay} />
            {way === 'site' ? <p className="mt-4 text-sm text-muted">{t('waySiteMap')}</p> : <><p className="my-5 text-sm text-muted">{t('chatHint')}</p>
            <ChatSteps part={part} about={t('chatStep1Hint')} prompt={request} missing={subject.trim() ? langMissing ? t('otherLangBad') : undefined : t('chatNeedSubject')} value={outline} onChange={(v) => { setOutline(v); setError(''); }}
              options={<div className="mb-3"><Choice<Size> label={t('chatSize')} value={size} onChange={setSize} options={[['short', t('chatShort')], ['auto', t('chatAuto')], ['expert', t('chatExpert')]]} /><p className="mt-2 text-sm text-muted">{t(`chat_${size}`)}</p></div>} /></>}</section>
          {found > 0 && !busy && <p role="status" className="flex items-center gap-2 font-extrabold"><Icon name="check" size={20} />{t('foundSkills', { n: numberText(lang, found) })}</p>}
          {listed && !busy && <MapCheck list={parts.at(-1)!.children} subject={subject.trim() || (head.title ?? '')} goal={goal.trim()} lang={writes} weekly={perWeek} due={until} hours={hours} />}
          {siteAi && texts.length > 0 && <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t('consent', { name: service })}</label>}
          {error && <p role="alert" className="text-warn">{error}{listed && ` ${t('listSafe', { n: numberText(lang, found) })}`}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {/* A finished list keeps all its layers as it is, so it comes before asking the AI to draw a new map from it. */}
            {(material || way === 'prompt') && <button type={whole ? 'submit' : 'button'} className={`key ${siteAi && !listed ? 'order-1' : 'go'}`} disabled={busy || langMissing || !material} onClick={whole ? undefined : fromTopics}>{t(on || !material ? 'createList' : 'createOutline')}</button>}
            {siteAi && <button className={`key ${listed ? '' : 'go'}`} disabled={busy || !subject.trim() || needsConsent || langMissing}>{busy ? t('creating') : t(listed ? 'createFresh' : 'createAi')}</button>}
            {!material && <button type="button" className="key" disabled={busy || !subject.trim() || langMissing} onClick={() => finish(createMap({ title: subject.trim(), levels, lang: writes, source: 'user', ...extra, ...times }, []))}>{t('createEmpty')}</button>}
          </div>
          {busy && <p role="status" className="text-muted">{t('creatingHint')}</p>}
          {siteAi ? <p className="text-sm text-muted">{t('consentNote', { name: service })}</p> : ai && !on && way === 'site' && <p className="rounded-2xl bg-raise p-4"><strong>{t('aiOffTitle')}.</strong> {t(door ? 'aiSignIn' : HOSTED ? 'aiHosted' : 'aiOffHint')}{HOSTED && <a className="key small mt-3 flex w-fit" href="#/settings">{t(door ? 'signIn' : 'keyAdd')}</a>}</p>}
        </form>
        <section><h2 className="text-xl">{t('readyMaps')}</h2><p className="mb-4 text-sm text-muted">{t('readyMapsHint')}</p>
          <div className="flex flex-col gap-3">{LIBRARY.map((e, i) => <button key={e.id} type="button" data-hue={i} className="flex items-center gap-4 rounded-2xl bg-(--hue) px-5 py-4 text-left text-lg font-extrabold text-(--face-ink) shadow-[0_5px_var(--deep)] transition active:translate-y-1 active:shadow-none" onClick={() => finish(fromLibrary(e.id, lang, extra))}>{name(e.title)}</button>)}</div></section>
      </div>
    </div>
  );
}
