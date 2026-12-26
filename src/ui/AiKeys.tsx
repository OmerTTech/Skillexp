import { useState, type FormEvent } from 'react';
import type { Service } from '../ai/providers.ts';
import { useT, type Key } from '../i18n/index.ts';
import { cleanKey, setKey, useKeys } from '../lib/keys.ts';
import { Icon } from './bits.tsx';

const SERVICES: [Service, string, Key, string][] = [
  ['gemini', 'Gemini', 'keyGemini', 'https://aistudio.google.com/apikey'],
  ['groq', 'Groq', 'keyGroq', 'https://console.groq.com/keys'],
];

/** One service: get a key, paste it, done. The key is tried before it is kept, and never shown again. */
function Service({ id, name, about, url }: { id: Service; name: string; about: Key; url: string }) {
  const { t } = useT();
  const saved = !!useKeys()[id];
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState<Key>();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const key = cleanKey(text);
    if (!key || busy) return;
    setBusy(true); setProblem(undefined);
    const state = await import('../ai/providers.ts').then((m) => m.checkKey(id, key)).catch(() => 'unreachable' as const);
    setBusy(false);
    if (state === 'ok') { setKey(id, key); setText(''); } else setProblem(state === 'bad' ? 'keyBad' : 'keyUnreachable');
  };
  return (
    <section className="rounded-2xl bg-raise p-4 sm:p-5" aria-label={name}>
      <h3 className="text-lg">{name}</h3><p className="mt-1 text-sm text-muted">{t(about)}</p>
      {saved ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p role="status" className="flex items-center gap-2 font-extrabold"><Icon name="check" size={18} />{t('keySaved')}</p>
        <button type="button" className="key small" aria-label={`${t('keyRemove')}: ${name}`} onClick={() => setKey(id, undefined)}>{t('keyRemove')}</button></div>
        : <form className="mt-3 flex flex-col gap-3" onSubmit={(e) => void save(e)}>
          <a className="key small self-start" href={url} target="_blank" rel="noreferrer">{t('keyGet')}</a>
          <div className="flex gap-2"><input type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label={t('keyLabel', { name })} placeholder={t('keyPaste')} value={text} aria-invalid={!!problem} onChange={(e) => { setText(e.target.value); setProblem(undefined); }} />
            <button className="key small go shrink-0" disabled={busy || !text.trim()}>{t(busy ? 'keyChecking' : 'keySave')}</button></div>
          {problem && <p role="alert" className="text-sm text-warn">{t(problem)}</p>}
        </form>}
    </section>
  );
}

export function AiKeys() {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-4">
      <p className="pt-1.5 text-muted">{t('keyIntro')}</p>
      {SERVICES.map(([id, name, about, url]) => <Service key={id} id={id} name={name} about={about} url={url} />)}
      <p className="text-sm text-muted">{t('keySafety')}</p>
    </div>
  );
}
