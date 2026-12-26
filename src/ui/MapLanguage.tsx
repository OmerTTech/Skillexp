import { useEffect, useMemo } from 'react';
import { isSiteLang, missing } from '../domain/languages.ts';
import type { SkillMap } from '../domain/types.ts';
import { LANGS, useT } from '../i18n/index.ts';
import { useAi } from '../lib/api.ts';
import { fillLanguages, translateMap, useTranslation } from '../lib/translate.ts';
import { useStore } from '../store/store.ts';
import { Icon } from './bits.tsx';
import { Flag } from './Lang.tsx';

/** The map follows the language of the site. Chosen languages fill themselves, any other one takes a tap, because the titles go to the AI service. */
export function MapLanguage({ map }: { map: SkillMap }) {
  const { t, lang } = useT();
  const ai = useAi(), on = !!ai?.length, job = useTranslation();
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
      <div className="mt-1.5 flex flex-wrap items-center gap-3">{on ? <button type="button" className="key small go" disabled={!!job.mapId} onClick={() => { patchMap(map.id, { langs: [...new Set([...(map.langs ?? [own]), lang])] }); void translateMap(map.id, lang); }}><Flag lang={lang} />{t('translateTo', { name: LANGS[lang] })}</button>
        : <a className="key small" href="#/settings">{t('keyAdd')}</a>}<span className="min-w-40 flex-1 text-sm text-muted">{t(on ? 'translateNote' : 'translateNeedsAi', { name: ai.join(' / ') })}</span></div>
      {job.problem && <p role="alert" className="mt-2 text-warn">{t(`ai_${job.problem}`)}</p>}</section>
  );
}
