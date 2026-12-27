import { useEffect, useRef } from 'react';
import { useT } from '../i18n/index.ts';
import { Dialog } from './bits.tsx';

/** A skill and its branches: filled means known. */
const Family = ({ all }: { all: boolean }) => (
  <svg viewBox="0 0 96 72" className="w-24 shrink-0" aria-hidden fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
    <path d="M39 28 25 49M48 30v16M57 28l14 21" opacity=".6" />
    <circle cx="48" cy="17" r="13" fill="currentColor" stroke="none" /><path d="m42 17 4.500 4.500L55 13" stroke="var(--face)" />
    {[18, 48, 78].map((x) => <g key={x}><circle cx={x} cy="57" r="9" fill={all ? 'currentColor' : 'none'} />{all && <path d={`m${x - 4} 57 3 3 5-6`} stroke="var(--face)" strokeWidth="3" />}</g>)}
  </svg>
);

/**
 * Finishing a skill that has branches is two different claims, so the person says which one: the skill alone,
 * or really everything below it. 1 and 2 choose; Enter and Space take the first, which claims less.
 */
export function WholeBranch({ title, count, onChoose, onClose }: { title: string; count: number; onChoose(all: boolean): void; onClose(): void }) {
  const { t } = useT();
  const choose = useRef(onChoose), first = useRef<HTMLButtonElement>(null);
  choose.current = onChoose;
  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const plain = !(e.target instanceof HTMLElement && e.target.closest('dialog button'));
      const all = e.key === '1' || (plain && (e.key === 'Enter' || e.key === ' ')) ? false : e.key === '2' ? true : undefined;
      if (all === undefined) return;
      e.preventDefault(); choose.current(all);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  const option = (all: boolean) => (
    <button ref={all ? undefined : first} type="button" className={`key flex-col !items-center gap-3 !p-5 text-center ${all ? '' : 'go'}`} onClick={() => onChoose(all)}>
      <Family all={all} />
      <span className="text-lg">{t(all ? 'wholeAll' : 'wholeOnly', { name: title })}</span>
      <span className="text-sm font-bold opacity-80">{t(all ? 'wholeAllHint' : 'wholeOnlyHint', { n: count })}</span>
      <span aria-hidden className="hidden gap-1.5 [@media(hover:hover)]:flex">{(all ? ['2'] : ['1', 'Enter', t('spaceKey')]).map((k) => <kbd key={k} className="rounded-md bg-black/15 px-2 font-sans text-sm leading-6">{k}</kbd>)}</span>
    </button>
  );
  return (
    <Dialog title={t('wholeTitle', { name: title })} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">{option(false)}{option(true)}</div>
      <p className="mt-4 text-sm text-muted">{t('wholeUndo')}</p>
    </Dialog>
  );
}
