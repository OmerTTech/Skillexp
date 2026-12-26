import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/index.ts';

interface Turnstile { render(box: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void }
declare global { interface Window { turnstile?: Turnstile } }

/** The public half of a Cloudflare Turnstile key. Without it nothing is loaded and nothing is asked. */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_KEY as string | undefined;
export const HUMAN_CHECK = !!SITE_KEY;

let script: Promise<Turnstile> | undefined;
const load = () => (script ??= window.turnstile ? Promise.resolve(window.turnstile) : new Promise<Turnstile>((done, fail) => {
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
  s.onload = () => (window.turnstile ? done(window.turnstile) : fail(new Error('no turnstile')));
  s.onerror = () => { s.remove(); fail(new Error('blocked')); };
  document.head.append(s);
}).catch((e: unknown) => { script = undefined; throw e; }));

/** Keeps bots from opening accounts by the hundred. Most people never have to do anything. A new `key` asks for a new answer, because each one works once. */
export function Human({ onToken }: { onToken(token: string | undefined): void }) {
  const { t, lang } = useT();
  const box = useRef<HTMLDivElement>(null), tell = useRef(onToken), [failed, setFailed] = useState(false), [round, setRound] = useState(0);
  tell.current = onToken;
  useEffect(() => {
    let id: string | undefined, gone = false;
    setFailed(false);
    load().then((ts) => {
      if (gone || !box.current) return;
      id = ts.render(box.current, {
        sitekey: SITE_KEY, size: 'flexible', theme: getComputedStyle(document.documentElement).colorScheme === 'light' ? 'light' : 'dark', language: lang === 'az' ? 'auto' : lang,
        callback: (token: string) => { setFailed(false); tell.current(token); },
        'expired-callback': () => tell.current(undefined),
        'error-callback': () => { tell.current(undefined); setFailed(true); return true; },
      });
    }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; tell.current(undefined); if (id) window.turnstile?.remove(id); };
  }, [lang, round]);
  return <div><div ref={box} className="min-h-[65px]" />{failed && <p role="alert" className="mt-1 text-warn">{t('humanFailed')} <button type="button" className="font-bold underline underline-offset-4" onClick={() => setRound(round + 1)}>{t('humanAgain')}</button></p>}</div>;
}
