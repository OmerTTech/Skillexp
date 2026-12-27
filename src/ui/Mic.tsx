import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.ts';
import type { Lang } from '../domain/types.ts';
import { Icon } from './bits.tsx';

interface Heard { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Listener { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: Heard) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; start(): void; stop(): void; abort(): void }
type Maker = new () => Listener;
const maker = () => { const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
const CODE: Record<Lang, string> = { az: 'az-AZ', en: 'en-US', tr: 'tr-TR' };
type Problem = 'micDenied' | 'micNone' | 'micLang' | 'micNet';
const PROBLEM: Record<string, Problem | undefined> = { 'not-allowed': 'micDenied', 'service-not-allowed': 'micDenied', 'audio-capture': 'micNone', 'language-not-supported': 'micLang', network: 'micNet' };

export const joined = (a: string, b: string) => (a && !/\s$/.test(a) ? `${a} ${b}` : a + b);

/** Speak instead of typing. The browser turns speech into text; where it cannot, there is no button. `onAdd` gets every finished phrase, so typing in between is not lost. */
export function Mic({ onAdd, onListen }: { onAdd(text: string): void; onListen?(on: boolean): void }) {
  const { t, lang } = useT();
  const [on, setOn] = useState(false), [hears, setHears] = useState(''), [problem, setProblem] = useState<Problem>();
  const rec = useRef<Listener>(null), wanted = useRef(false), now = useRef(''), add = useRef(onAdd), tell = useRef(onListen);
  add.current = onAdd; tell.current = onListen;
  /** Words that are not final yet count too when listening ends early. */
  const flush = () => { const rest = now.current.trim(); now.current = ''; if (rest) add.current(rest); };
  useEffect(() => () => { wanted.current = false; if (rec.current) { rec.current.onresult = rec.current.onend = rec.current.onerror = null; rec.current.abort(); flush(); } }, []);
  const Make = maker();
  if (!Make) return null;
  const end = () => { wanted.current = false; rec.current = null; flush(); setHears(''); setOn(false); tell.current?.(false); };
  const start = () => {
    const r = new Make();
    let quiet = 0;
    r.lang = CODE[lang]; r.interimResults = true;
    // Chrome on Android repeats earlier words when it listens without a pause, so there every phrase is its own turn.
    r.continuous = !/Android/i.test(navigator.userAgent);
    r.onresult = (e) => {
      quiet = 0;
      let open = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]!, text = x[0]!.transcript.trim(); if (!x.isFinal) open = joined(open, text); else if (text) add.current(text); }
      now.current = open; setHears(open);
    };
    r.onerror = (e) => { const p = PROBLEM[e.error]; if (p) { wanted.current = false; setProblem(p); } };
    // Browsers stop listening after a silence. A thinking pause must not end it, a forgotten microphone should.
    r.onend = () => { flush(); if (wanted.current && quiet++ < 3) { try { r.start(); return; } catch { /* already over */ } } end(); };
    rec.current = r; wanted.current = true; setProblem(undefined);
    try { r.start(); setOn(true); tell.current?.(true); } catch { end(); }
  };
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><button type="button" className={`key small ${on ? 'go' : ''}`} aria-pressed={on} onClick={() => { if (on) { wanted.current = false; rec.current?.stop(); } else start(); }}><Icon name="mic" size={18} />{t(on ? 'micStop' : 'micStart')}</button>
        <span role="status" className="min-w-40 flex-1 text-sm text-muted">{on ? hears || t('micHears') : t('micNote')}</span></div>
      {problem && <p role="alert" className="mt-2 text-sm text-warn">{t(problem)}</p>}
    </div>
  );
}
