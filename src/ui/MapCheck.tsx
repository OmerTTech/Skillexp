import { useMemo, useState } from 'react';
import { repairPrompt, timeText } from '../domain/chat-prompt.ts';
import { CHECK_FROM, checkMap, type Flaw } from '../domain/quality.ts';
import type { Proposal } from '../domain/tree.ts';
import type { MapLang } from '../domain/types.ts';
import { numberText, useT } from '../i18n/index.ts';
import { Icon } from './bits.tsx';
import { count } from './ChatSteps.tsx';

/** Measures an answer before it becomes a map, and hands over the words that make the chat repair it. */
export function MapCheck({ list, subject, goal, lang: writes, weekly, due, hours }: { list: Proposal[]; subject: string; goal: string; lang: MapLang; weekly: number | undefined; due: string | undefined; hours: number | undefined }) {
  const { t, lang } = useT();
  const [copied, setCopied] = useState(false), [closed, setClosed] = useState<string>();
  const flaws = useMemo(() => checkMap(list, hours), [list, hours]), all = useMemo(() => count(list), [list]);
  // Only maps that came with levels and hours can be judged.
  const judged = useMemo(() => { let n = 0; const walk = (l: Proposal[]) => l.forEach((x) => { if (x.level !== undefined && x.hours) n++; walk(x.children ?? []); }); walk(list); return n >= all * 0.7; }, [list, all]);
  if (all < CHECK_FROM || !judged) return null;
  const num = (n: number) => numberText(lang, n);
  const say = (f: Flaw) => f.kind === 'pattern' ? t('checkPattern') : f.kind === 'order' ? t('checkOrder', { n: num(f.n), all: num(f.all) }) : f.kind === 'time' ? t('checkTime', { a: num(f.a), b: num(f.b), n: num(f.n) }) : t('checkRepeats', { n: num(f.n), names: f.names.slice(0, 4).join(', ') });
  const copy = async () => {
    const text = repairPrompt({ subject, goal, lang: writes, time: timeText(weekly, due, hours), flaws, count: all });
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { setClosed(text); }
  };
  return (
    <section className="sheet p-5" data-testid="map-check" aria-live="polite"><h2 className="mb-3 text-xl">{t('checkTitle')}</h2>
      {flaws.length ? <>
        <p className="mb-3">{t('checkBad')}</p>
        <ul className="flex flex-col gap-2.5">{flaws.map((f) => <li key={f.kind} className="flex gap-3"><span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-gold text-sm font-black text-[#2f2203]">!</span><span>{say(f)}</span></li>)}</ul>
        <button type="button" className="key small go mt-5" onClick={() => void copy()}><Icon name={copied ? 'check' : 'file'} size={18} />{t(copied ? 'chatCopied' : 'checkCopy')}</button>
        <p className="mt-3 text-sm text-muted">{t('checkNext')}</p>
        {closed && <label className="mt-3 block text-sm">{t('chatManual')}<textarea readOnly rows={5} className="mt-2 font-mono" value={closed} onFocus={(e) => e.currentTarget.select()} /></label>}
      </> : <p className="flex gap-3"><Icon name="check" size={22} /><span>{t('checkGood')}</span></p>}
    </section>
  );
}
