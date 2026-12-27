import { useEffect, useMemo, useState } from 'react';
import { readTranslation, translatePrompt } from '../domain/chat-prompt.ts';
import { isSiteLang, missing } from '../domain/languages.ts';
import { tx } from '../domain/tree.ts';
import type { SkillMap } from '../domain/types.ts';
import { LANGS, useT } from '../i18n/index.ts';
import { useAi } from '../lib/api.ts';
import { fillLanguages, translateMap, useTranslation } from '../lib/translate.ts';
import { useStore } from '../store/store.ts';
import { Dialog, Icon } from './bits.tsx';
import { ChatSteps } from './ChatSteps.tsx';
import { WayKeys } from './Ways.tsx';
import { play } from '../lib/sound.ts';
import { Flag } from './Lang.tsx';

/** The map follows the language of the site. Chosen languages fill themselves, any other one takes a tap, because the titles go to the AI service. */
export function MapLanguage({ map }: { map: SkillMap }) {
  const { t, lang } = useT();
  const ai = useAi(), on = !!ai?.length, job = useTranslation(), [chat, setChat] = useState(false);
  const lacking = useMemo(() => missing(map, lang).length, [map, lang]);
  useEffect(() => { if (on && map.langs?.length && !job.mapId) void fillLanguages(map.id); }, [on, map, job.mapId]);
  if (job.mapId === map.id) return <p role="status" className="sheet flex w-fit items-center gap-3 px-4 py-2.5 font-extrabold shadow-xl"><Flag lang={job.lang!} />{t('translating', { a: job.done, b: job.total })}</p>;
  const own = map.lang;
  // A map in a language the site does not speak was asked for in exactly that language.
  if (!lacking || !ai || !isSiteLang(own) || map.keep?.includes(lang)) return null;
  const { patchMap } = useStore.getState();
  return (
    <section className="sheet w-fit max-w-xs px-4 py-3 shadow-xl"><div className="flex items-start gap-3"><p className="flex-1 pt-1 font-extrabold">{t('otherLanguage')}</p>
      <button type="button" className="key quiet -mr-2 !min-h-8 !p-1" aria-label={t('close')} onClick={() => patchMap(map.id, { keep: [...(map.keep ?? []), lang] })}><Icon name="close" size={18} /></button></div>
      <p className="mb-3 mt-1.5 flex items-center gap-2 font-bold"><Flag lang={lang} />{t('translateTo', { name: LANGS[lang] })}</p>
      <WayKeys about={t('translateTo', { name: LANGS[lang] })} busy={!on || !!job.mapId} onPrompt={() => setChat(true)} onSite={() => { patchMap(map.id, { langs: [...new Set([...(map.langs ?? [own]), lang])] }); void translateMap(map.id, lang); }} />
      <p className="mt-2 text-sm text-muted">{t(on ? 'translateNote' : 'translateNeedsAi', { name: ai.join(' / ') })}{!on && <> <a className="text-accent underline" href="#/settings">{t('keyAdd')}</a></>}</p>
      {chat && <ChatTranslate map={map} onClose={() => setChat(false)} />}
      {job.problem && <p role="alert" className="mt-2 text-warn">{t(`ai_${job.problem}`)}</p>}</section>
  );
}

function ChatTranslate({ map, onClose }: { map: SkillMap; onClose(): void }) {
  const { t, lang } = useT();
  const [value, setValue] = useState(''), texts = useMemo(() => missing(map, lang), [map, lang]), got = useMemo(() => readTranslation(value, texts), [value, texts]);
  return (
    <Dialog title={t('translateTo', { name: LANGS[lang] })} onClose={onClose}>
      <ChatSteps about={t('translateStep1', { n: texts.length })} prompt={() => translatePrompt({ subject: tx(map.title, map.lang), from: map.lang, to: lang, texts })} value={value} onChange={setValue} />
      {got.size > 0 && <p role="status" className="mt-5 font-extrabold">{t('translateGot', { a: got.size, b: texts.length })}</p>}
      {value.trim().length > 40 && !got.size && <p role="alert" className="mt-5 text-warn">{t('translateNone')}</p>}
      <button type="button" className="key go mt-5" disabled={!got.size} onClick={() => { useStore.getState().addTexts(map.id, lang, got); play('step'); onClose(); }}>{t('save')}</button>
    </Dialog>
  );
}
