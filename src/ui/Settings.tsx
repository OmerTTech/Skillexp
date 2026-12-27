import { useRef, useState, type ReactNode } from 'react';
import { LANGS, useT, type Key } from '../i18n/index.ts';
import type { Lang } from '../domain/types.ts';
import { HOSTED, useAi, useAiDoor, useSiteAi } from '../lib/api.ts';
import { installed, isIos, giveFile, useInstall } from '../lib/device.ts';
import { play } from '../lib/sound.ts';
import { useStore, type Settings as S } from '../store/store.ts';
import { ACCOUNTS } from '../sync/account.ts';
import { Account } from './Account.tsx';
import { AiKeys } from './AiKeys.tsx';
import { Choice, Dialog } from './bits.tsx';
import { Flag } from './Lang.tsx';

const KEYS: [string, Key][] = [['Enter, Space, M', 'k_open'], ['C', 'k_done'], ['K', 'k_know'], ['E', 'k_practice'], ['1–4', 'k_learned'], ['P', 'k_path'], ['R', 'k_review'], ['O', 'k_reopen'], ['Esc', 'k_up'], ['←↑↓→', 'k_move'], ['F', 'k_fit'], ['T', 'fullOn'], ['Ctrl K', 'k_search'], ['Ctrl Z', 'k_undo'], ['Ctrl Y', 'k_redo']];
const Row = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-x-8 gap-y-3 border-t-2 border-line py-6 sm:grid-cols-[200px_1fr]"><h2 className="pt-1.5 text-lg">{title}</h2><div>{children}</div></section>
);

export function Settings() {
  const { t } = useT();
  const { settings: s, set, exportData, importData, wipe } = useStore();
  const ai = useAi(), door = useAiDoor(), site = useSiteAi();
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<Key>(), [asking, setAsking] = useState(false);
  const install = useInstall();
  const download = () => giveFile(`skillexp-${new Date().toISOString().slice(0, 10)}.json`, exportData());
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <h1 className="mb-6 text-4xl sm:text-5xl">{t('settings')}</h1>
      {ACCOUNTS && <Row title={t('account')}><Account /></Row>}
      <Row title={t('language')}><Choice label={t('language')} value={s.lang} options={Object.entries(LANGS) as [Lang, string][]} icon={(l) => <Flag lang={l} />} onChange={(lang) => set({ lang })} /></Row>
      <Row title={t('theme')}><Choice<S['theme']> label={t('theme')} value={s.theme} options={[['dark', t('dark')], ['light', t('light')], ['system', t('system')]]} onChange={(theme) => set({ theme })} /></Row>
      <Row title={t('motion')}><Choice<S['motion']> label={t('motion')} value={s.motion} options={[['system', t('system')], ['full', t('motionFull')], ['off', t('motionOff')]]} onChange={(motion) => set({ motion })} /></Row>
      <Row title={t('sound')}><label className="flex items-center gap-3 pt-1.5"><input type="checkbox" checked={s.sound} onChange={(e) => set({ sound: e.target.checked })} />{t('sound')}</label>
        {s.sound && <div className="mt-4 flex flex-col gap-4"><Choice<S['soundStyle']> label={t('soundStyle')} value={s.soundStyle} options={[['glass', t('glass')], ['soft', t('soft')], ['click', t('click')]]} onChange={(soundStyle) => { set({ soundStyle }); play('complete'); }} />
          <label className="flex items-center gap-4"><span className="shrink-0">{t('volume')}</span><input type="range" min={0} max={1} step={0.05} value={s.volume} className="flex-1" onChange={(e) => set({ volume: Number(e.target.value) })} /><button type="button" className="key small" onClick={() => play('complete')}>{t('tryIt')}</button></label></div>}</Row>
      <Row title={t('ai')}>{HOSTED ? <>{door ? <p className="mb-4 pt-1.5">{t('aiSignIn')}</p> : !!ai?.length && <p className="mb-4 pt-1.5">{t('aiOn', { names: ai.join(', ') })}</p>}{site ? <details><summary className="cursor-pointer font-bold">{t('keyOwn')}</summary><div className="mt-2"><AiKeys /></div></details> : <AiKeys />}</> : ai?.length ? <p className="pt-1.5">{t('aiOn', { names: ai.join(', ') })}</p> : ai && <><p className="pt-1.5 font-extrabold">{t('aiOffTitle')}</p><p className="mt-1 text-muted">{t('aiHow')}</p></>}</Row>
      <Row title={t('install')}>{installed() ? <p className="pt-1.5">{t('installed')}</p> : install ? <button type="button" className="key small" onClick={install}>{t('installIt')}</button> : <p className="pt-1.5 text-muted">{t(isIos() ? 'installIos' : 'installOther')}</p>}</Row>
      <Row title={t('shortcuts')}><dl className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-2.5">{KEYS.map(([k, d]) => <div key={k} className="contents"><dt><kbd className="inline-block min-w-11 rounded-lg bg-high px-2.5 py-1 text-center font-sans font-extrabold shadow-[inset_0_-3px_var(--line)]">{k}</kbd></dt><dd>{t(d)}</dd></div>)}</dl></Row>
      <Row title={t('data')}><p className="mb-4 pt-1.5 text-muted">{t('dataHint')}</p>
        <div className="flex flex-wrap gap-3"><button type="button" className="key small" onClick={() => void download()}>{t('exportIt')}</button><button type="button" className="key small" onClick={() => file.current?.click()}>{t('importIt')}</button><button type="button" className="key small text-warn" onClick={() => setAsking(true)}>{t('wipe')}</button></div>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" data-testid="backup" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then((raw) => setMessage(importData(raw) ? 'importOk' : 'importBad')); }} />
        {message && <p role="status" className={`mt-3 ${message === 'importBad' ? 'text-warn' : ''}`}>{t(message)}</p>}</Row>
      {asking && <Dialog title={t('wipe')} onClose={() => setAsking(false)}><p className="mb-6 text-lg">{t('wipeAsk')}</p><div className="flex flex-wrap gap-3"><button type="button" className="key text-warn" onClick={() => void wipe().then(() => setAsking(false))}>{t('wipeYes')}</button><button type="button" className="key quiet" onClick={() => setAsking(false)}>{t('cancel')}</button></div></Dialog>}
    </div>
  );
}
