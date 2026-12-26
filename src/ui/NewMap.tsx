import { useMemo, useRef, useState, type ReactNode } from 'react';
import { fromLibrary, LIBRARY } from '../data/library.ts';
import { chatPrompt } from '../domain/chat-prompt.ts';
import { parseOutline } from '../domain/outline.ts';
import { createMap, LEVEL_SETS, parseLevels, tx, type Proposal } from '../domain/tree.ts';
import { ALL_LANGS } from '../domain/languages.ts';
import type { Lang, Text } from '../domain/types.ts';
import { LANGS, numberText, useT } from '../i18n/index.ts';
import { ask, HOSTED, problemOf, useAi, useAiDoor } from '../lib/api.ts';
import { DocError, MAX_FILES, readDocument, type DocProblem } from '../lib/docs.ts';
import { keepStorage } from '../lib/device.ts';
import { go } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { Choice, Field, Icon } from './bits.tsx';
import { Flag } from './Lang.tsx';

type LevelMode = 'auto' | 'general' | 'cefr' | 'custom';
interface Doc { id: number; name: string; text?: string; problem?: DocProblem }
let docId = 0;

/** Whatever was pasted, the page must stay usable. */
const read = (text: string): Proposal[] => { try { return parseOutline(text); } catch (e) { console.error(e); return []; } };

const CHATS = [['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/'], ['Claude', 'https://claude.ai/new']] as const;
const Step = ({ n, title, text, children }: { n: number; title: string; text: string; children: ReactNode }) => (
  <li className="flex gap-4"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-accent font-black text-bg">{n}</span>
    <div className="min-w-0 flex-1"><p className="font-extrabold">{title}</p><p className="mb-3 text-sm text-muted">{text}</p>{children}</div></li>
);

export function NewMap({ first }: { first: boolean }) {
  const { t, name, lang } = useT();
  const ai = useAi(), door = useAiDoor();
  const [subject, setSubject] = useState(''), [goal, setGoal] = useState(''), [known, setKnown] = useState(''), [outline, setOutline] = useState('');
  const [mode, setMode] = useState<LevelMode>('auto'), [custom, setCustom] = useState('');
  const [docs, setDocs] = useState<Doc[]>([]), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [copied, setCopied] = useState<'yes' | 'no'>(), [picked, setPicked] = useState<Lang[]>();
  const file = useRef<HTMLInputElement>(null);
  const on = !!ai?.length, service = ai?.join(' / ') ?? '';
  const ready = useMemo(() => LIBRARY.find((e) => subject.trim().length > 2 && e.match.test(subject)), [subject]);
  const texts = docs.flatMap((d) => (d.text ? [d.text] : []));
  const levels: Text[] = mode === 'custom' ? parseLevels(custom) : mode === 'cefr' ? LEVEL_SETS.cefr : mode === 'general' ? LEVEL_SETS.general : [];
  // The map is written in the language on screen, or in the first chosen one, and then translated into the others.
  const langs = picked ?? [lang], writes = langs.includes(lang) ? lang : langs[0]!, chosen = picked ? { langs, ...(langs.includes(lang) ? {} : { keep: [lang] }) } : {};
  const extra = { goal: goal.trim(), known: known.trim() };
  const pickLang = (l: Lang) => { const next = langs.includes(l) ? langs.filter((x) => x !== l) : ALL_LANGS.filter((x) => x === l || langs.includes(x)); if (next.length) setPicked(next); };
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
      finish(createMap({ title: r.title || subject.trim(), domain: r.domain, levels: levels.length ? levels : r.levels, lang: writes, source: share.length ? 'document' : 'ai', ...extra, ...chosen }, r.nodes));
    } catch (e) { setError(t(`ai_${problemOf(e)}`)); }
    setBusy(false);
  };
  const request = () => chatPrompt({ subject: subject.trim(), ...extra, levels: (levels.length ? levels : LEVEL_SETS.general).map((l) => tx(l, lang)), lang });
  // The clipboard is closed to pages opened over plain http, for example from a phone in the same Wi-Fi.
  const copy = async () => { try { await navigator.clipboard.writeText(request()); setCopied('yes'); setTimeout(() => setCopied(undefined), 4000); } catch { setCopied('no'); } };
  const parts = useMemo(() => [...docs.map((d) => ({ title: d.name.replace(/\.[^.]+$/, ''), text: d.text ?? '' })), { title: t('outline'), text: outline }]
    .map((x) => ({ title: x.title, children: read(x.text) })).filter((p) => p.children.length), [docs, outline, t]);
  const found = useMemo(() => { const count = (l: Proposal[]): number => l.reduce((s, n) => s + 1 + count(n.children ?? []), 0); return parts.reduce((s, p) => s + count(p.children), 0); }, [parts]);
  const fromTopics = () => {
    if (!parts.length) { setError(t('noStructure')); return; }
    // Several files stay separate branches; one file is the map itself.
    const list = parts.length === 1 ? parts[0]!.children : parts;
    try { finish(createMap({ title: subject.trim() || t('newMap'), levels, lang: writes, source: texts.length ? 'document' : 'user', ...extra, ...chosen }, list)); } catch { setError(t('noStructure')); }
  };
  const listed = outline.trim().length > 0 && found > 4;
  const material = texts.length > 0 || outline.trim().length > 0, needsConsent = on && texts.length > 0 && !consent;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <h1 className="text-4xl leading-tight sm:text-5xl">{first ? t('welcome') : t('newMap')}</h1>
      <p className="mb-8 mt-2 max-w-2xl text-lg text-muted">{t('welcomeLead')}</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form className="flex flex-col gap-6" onSubmit={(e) => { e.preventDefault(); if (!busy && subject.trim() && on && !needsConsent) void withAi(); }}>
          <div><Field label={t('subject')}><input className="!py-4 text-xl font-bold" value={subject} maxLength={200} autoFocus onChange={(e) => setSubject(e.target.value)} placeholder={t('subjectHint')} /></Field>
            {ready && <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-raise px-4 py-3"><span className="flex-1">{t('readyMatch', { name: name(ready.title) })}</span><button type="button" className="key small go" onClick={() => finish(fromLibrary(ready.id, lang, extra))}>{t('useIt')}</button></div>}</div>
          <Field label={t('goal')}><input value={goal} maxLength={500} onChange={(e) => setGoal(e.target.value)} placeholder={t('goalHint')} /></Field>
          <Field label={t('known')}><textarea rows={3} value={known} maxLength={3000} onChange={(e) => setKnown(e.target.value)} placeholder={t('knownHint')} /></Field>
          <div><p className="mb-2 font-extrabold">{t('levels')}</p><Choice<LevelMode> label={t('levels')} value={mode} onChange={setMode} options={[['auto', t('levelsAuto')], ['general', t('levelsGeneral')], ['cefr', t('levelsCefr')], ['custom', t('levelsCustom')]]} />
            {mode === 'custom' && <input className="mt-3" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={t('levelsCustomHint')} aria-label={t('levelsCustom')} />}</div>
          {on && <div role="group" aria-label={t('mapLangs')}><p className="font-extrabold">{t('mapLangs')}</p><p className="mb-3 text-sm text-muted">{t('mapLangsHint')}</p>
            <div className="flex flex-wrap gap-2">{ALL_LANGS.map((l) => <button key={l} type="button" className="key small" aria-pressed={langs.includes(l)} onClick={() => pickLang(l)}><Flag lang={l} />{LANGS[l]}{langs.includes(l) && <Icon name="check" size={16} />}</button>)}
              <button type="button" className="key small" aria-pressed={langs.length === ALL_LANGS.length} onClick={() => setPicked(langs.length === ALL_LANGS.length ? [lang] : ALL_LANGS)}>{t('allLangs')}</button></div></div>}
          <div><p className="mb-1 font-extrabold">{t('files')}</p><p className="mb-3 text-sm text-muted">{t('filesHint')}</p>
            <input ref={file} type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden" data-testid="files" onChange={(e) => void pick(e.target.files)} />
            <button type="button" className="key small" onClick={() => file.current?.click()}><Icon name="file" size={18} />{t('chooseFiles')}</button>
            <ul className="mt-3 flex flex-col gap-2">{docs.map((d) => <li key={d.id} className="flex items-center gap-3 rounded-xl bg-raise px-4 py-2.5"><span className="min-w-0 flex-1"><strong className="block truncate">{d.name}</strong><span className={`text-sm ${d.problem ? 'text-warn' : 'text-muted'}`}>{d.problem ? t(`doc_${d.problem}`) : d.text ? t('charsRead', { n: numberText(lang, d.text.length) }) : t('readingFile')}</span></span>
              <button type="button" className="key quiet" aria-label={`${t('remove')}: ${d.name}`} onClick={() => setDocs(docs.filter((x) => x.id !== d.id))}><Icon name="close" size={18} /></button></li>)}</ul></div>
          {!ai || on ? <Field label={t('outline')} hint={t('outlineHint')}><textarea rows={4} className="font-mono" value={outline} onChange={(e) => { setOutline(e.target.value); setError(''); }} /></Field>
            : <section className="rounded-2xl bg-raise p-4 sm:p-5"><h2 className="text-xl">{t('chatTitle')}</h2><p className="mb-5 mt-1 text-sm text-muted">{t('chatHint')}</p>
              <ol className="flex flex-col gap-6">
                <Step n={1} title={t('chatStep1')} text={subject.trim() ? t('chatStep1Hint') : t('chatNeedSubject')}>
                  <button type="button" className="key small" disabled={!subject.trim()} onClick={() => void copy()}>{copied === 'yes' && <Icon name="check" size={18} />}{t(copied === 'yes' ? 'chatCopied' : 'chatCopy')}</button>
                  {copied === 'no' && <label className="mt-3 block text-sm">{t('chatManual')}<textarea readOnly rows={5} className="mt-2 font-mono" value={request()} onFocus={(e) => e.currentTarget.select()} /></label>}
                </Step>
                <Step n={2} title={t('chatStep2')} text={t('chatStep2Hint')}>
                  <div className="flex flex-wrap gap-2">{CHATS.map(([label, url]) => <a key={url} className="key small" href={url} target="_blank" rel="noreferrer">{label}</a>)}</div>
                </Step>
                <Step n={3} title={t('chatStep3')} text={t('chatStep3Hint')}>
                  <textarea rows={6} className="font-mono" aria-label={t('chatStep3')} value={outline} onChange={(e) => { setOutline(e.target.value); setError(''); }} />
                </Step>
              </ol></section>}
          {found > 0 && !busy && <p role="status" className="flex items-center gap-2 font-extrabold"><Icon name="check" size={20} />{t('foundSkills', { n: numberText(lang, found) })}</p>}
          {on && texts.length > 0 && <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t('consent', { name: service })}</label>}
          {error && <p role="alert" className="text-warn">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            {/* A finished list keeps all its layers as it is, so it comes before asking the AI to draw a new map from it. */}
            {material && <button type="button" className={`key ${on && !listed ? 'order-1' : 'go'}`} disabled={busy} onClick={fromTopics}>{t(on ? 'createList' : 'createOutline')}</button>}
            {on && <button className={`key ${listed ? '' : 'go'}`} disabled={busy || !subject.trim() || needsConsent}>{busy ? t('creating') : t(listed ? 'createFresh' : 'createAi')}</button>}
            {!material && <button type="button" className="key" disabled={busy || !subject.trim()} onClick={() => finish(createMap({ title: subject.trim(), levels, lang, source: 'user', ...extra }, []))}>{t('createEmpty')}</button>}
          </div>
          {busy && <p role="status" className="text-muted">{t('creatingHint')}</p>}
          {on ? <p className="text-sm text-muted">{t('consentNote', { name: service })}</p> : ai && <p className="rounded-2xl bg-raise p-4"><strong>{t('aiOffTitle')}.</strong> {t(door ? 'aiSignIn' : HOSTED ? 'aiHosted' : 'aiOffHint')}{HOSTED && <a className="key small mt-3 flex w-fit" href="#/settings">{t(door ? 'signIn' : 'keyAdd')}</a>}</p>}
        </form>
        <section><h2 className="text-xl">{t('readyMaps')}</h2><p className="mb-4 text-sm text-muted">{t('readyMapsHint')}</p>
          <div className="flex flex-col gap-3">{LIBRARY.map((e, i) => <button key={e.id} type="button" data-hue={i} className="flex items-center gap-4 rounded-2xl bg-(--hue) px-5 py-4 text-left text-lg font-extrabold text-(--face-ink) shadow-[0_5px_var(--deep)] transition active:translate-y-1 active:shadow-none" onClick={() => finish(fromLibrary(e.id, lang, extra))}>{name(e.title)}</button>)}</div></section>
      </div>
    </div>
  );
}
