import { useState } from 'react';
import { useT } from '../i18n/index.ts';
import { HOSTED, useAi, useAiDoor } from '../lib/api.ts';
import { Icon } from './bits.tsx';

/** Two ways to use AI, the same in every window: a ready prompt for a chat of one's own, or the AI of the site. */
export type Way = 'prompt' | 'site';
const KEY = 'skillexp.way';
/** The prompt is recommended. Whoever chose the site keeps it in every window. */
export function useWay(): [Way, (w: Way) => void] {
  const [way, set] = useState<Way>(() => { try { return localStorage.getItem(KEY) === 'site' ? 'site' : 'prompt'; } catch { return 'prompt'; } });
  return [way, (w) => { set(w); try { localStorage.setItem(KEY, w); } catch { /* private window */ } }];
}

export function Ways({ value, onChange }: { value: Way; onChange(w: Way): void }) {
  const { t } = useT(), ai = useAi();
  const card = (w: Way, title: string, text: string) => (
    <button type="button" aria-pressed={value === w} onClick={() => onChange(w)} className={`flex flex-col justify-start rounded-2xl border-2 p-4 text-left transition ${value === w ? 'border-accent bg-high' : 'border-line hover:border-muted'}`}>
      <span className="flex flex-wrap items-center gap-2 font-extrabold"><span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${value === w ? 'border-accent bg-accent text-bg' : 'border-muted'}`}>{value === w && <Icon name="check" size={12} />}</span>{title}
        {w === 'prompt' && <span className="rounded-full bg-gold px-2 py-0.5 text-xs text-[#2a2000]">{t('wayBest')}</span>}</span>
      <span className="mt-1.5 block text-sm text-muted">{text}</span>
    </button>
  );
  return <div role="group" aria-label={t('wayTitle')} className="grid gap-3 sm:grid-cols-2">{card('prompt', t('wayPrompt'), t('wayPromptText'))}{card('site', t('waySite'), t('waySiteText', { name: ai?.length ? ai.join(' / ') : 'Gemini / Groq' }))}</div>;
}

/** The same choice as two buttons, where a press does the work at once. */
export function WayKeys({ about, site, busy, brief, first = 'prompt', onPrompt, onSite }: { about?: string; /** The recommended one: green and in front. */ first?: Way; /** Its words while it works. */ site?: string | undefined; busy: boolean; /** The advice already stands nearby. */ brief?: boolean; onPrompt(): void; onSite(): void }) {
  const { t } = useT(), full = (x: string) => (about ? { 'aria-label': `${about}: ${x}` } : {});
  const look = (w: Way) => `key small ${w === first ? 'go' : ''}`;
  const both = [<button key="prompt" type="button" className={look('prompt')} {...full(t('wayPrompt'))} onClick={onPrompt}><Icon name="file" size={18} />{t('wayPrompt')}</button>,
    <button key="site" type="button" className={look('site')} disabled={busy} {...full(site ?? t('waySite'))} onClick={onSite}><Icon name="star" size={18} />{site ?? t('waySite')}</button>];
  return <>
    <div className="flex flex-wrap gap-2">{first === 'site' ? both.reverse() : both}</div>
    {!brief && <p className="mt-2 text-sm text-muted">{t(first === 'site' ? 'wayMarks' : 'wayNote')}</p>}
  </>;
}

/** Why the AI of the site cannot be used right now, and the way to it. */
export function NoAi() {
  const { t } = useT(), door = useAiDoor();
  return <div role="status" className="rounded-xl bg-bg p-3.5"><p className="mb-3 text-sm">{t(door ? 'aiSignIn' : HOSTED ? 'wayNeedsKey' : 'wayOffline')}</p><a className="key small" href="#/settings">{t(door ? 'signIn' : HOSTED ? 'keyAdd' : 'settings')}</a></div>;
}
