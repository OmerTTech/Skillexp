import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../domain/types.ts';
import { LANGS, useT } from '../i18n/index.ts';
import { firstVisit, useStore } from '../store/store.ts';
import { Dialog, Icon } from './bits.tsx';

/** Drawn, because Windows shows flag emoji as two letters. Always next to the name of the language, never alone in a choice. */
export const Flag = ({ lang, size = 24 }: { lang: Lang; size?: number }) => (
  <svg width={size} height={size * 0.7} viewBox="0 0 30 21" aria-hidden className="shrink-0 overflow-hidden rounded-[4px]">
    {lang === 'az' ? <><path fill="#00b5e2" d="M0 0h30v7H0z" /><path fill="#ef3340" d="M0 7h30v7H0z" /><path fill="#509e2f" d="M0 14h30v7H0z" /><circle cx={14} cy={10.5} r={2.9} fill="#fff" /><circle cx={14.8} cy={10.5} r={2.4} fill="#ef3340" /><path fill="#fff" d="M17.6 8.6l.5 1.1 1.2-.4-.5 1.2.5 1.1-1.2-.4-.5 1.2-.5-1.2-1.2.4.5-1.1-.5-1.2 1.2.4z" /></>
      : lang === 'tr' ? <><path fill="#e30a17" d="M0 0h30v21H0z" /><circle cx={11.5} cy={10.5} r={5.2} fill="#fff" /><circle cx={12.8} cy={10.5} r={4.2} fill="#e30a17" /><path fill="#fff" d="M16 10.5l4.3-1.4-2.7 3.7V8.2l2.7 3.7z" /></>
      : <><path fill="#012169" d="M0 0h30v21H0z" /><path stroke="#fff" strokeWidth={4.2} d="M0 0l30 21M30 0L0 21" /><path stroke="#c8102e" strokeWidth={1.6} d="M0 0l30 21M30 0L0 21" /><path stroke="#fff" strokeWidth={7} d="M15 0v21M0 10.5h30" /><path stroke="#c8102e" strokeWidth={4} d="M15 0v21M0 10.5h30" /></>}
  </svg>
);

/** The first thing anybody sees: one tap chooses the language of the site. Closing it means English. */
export function FirstLanguage() {
  const { t } = useT(), [open, setOpen] = useState(firstVisit);
  const choose = (lang: Lang) => { useStore.getState().set({ lang }); setOpen(false); };
  return open && <Dialog title={t('chooseLang')} onClose={() => choose('en')}>
    <div data-first-visit className="flex flex-col gap-3">{(['en', 'az', 'tr'] as const).map((l) => <button key={l} type="button" lang={l} data-lang={l} className={`key !justify-start !py-3.5 text-lg ${l === 'en' ? 'go' : ''}`} onClick={() => choose(l)}><Flag lang={l} size={32} />{LANGS[l]}</button>)}</div>
    <p className="mt-4 text-sm text-muted">{t('chooseLangNote')}</p></Dialog>;
}

/** `up`: the list opens upwards, for the bottom of the side menu. */
export function LangPicker({ up, compact }: { up?: boolean; compact?: boolean }) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    addEventListener('pointerdown', away); addEventListener('focusin', away); addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', away); removeEventListener('focusin', away); removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" data-testid="language" className={`flex items-center rounded-xl py-2 font-extrabold ${up ? 'gap-2 px-1.5 text-[15px] hover:bg-high' : 'gap-2.5 px-2.5 hover:bg-raise'}`} aria-label={`${t('language')}: ${LANGS[lang]}`} aria-expanded={open} onClick={() => setOpen(!open)}><Flag lang={lang} />{!compact && <span className="short:hidden">{LANGS[lang]}</span>}<Icon name="down" size={16} /></button>
      {open && <ul className={`rise sheet absolute z-50 w-52 p-1.5 shadow-2xl ${up ? 'bottom-full left-0 mb-1 short:left-auto short:right-0 short:w-48' : 'right-0 top-full mt-1'}`}>{(Object.keys(LANGS) as Lang[]).map((l) => <li key={l}>
        <button type="button" data-lang={l} aria-pressed={l === lang} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left font-extrabold hover:bg-high" onClick={() => { useStore.getState().set({ lang: l }); setOpen(false); }}><Flag lang={l} />{LANGS[l]}{l === lang && <span className="ml-auto"><Icon name="check" size={18} /></span>}</button></li>)}</ul>}
    </div>
  );
}
