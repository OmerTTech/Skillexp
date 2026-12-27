import { useRef, useState } from 'react';
import type { SkillMap } from '../domain/types.ts';
import { percent, useT } from '../i18n/index.ts';
import { go, href } from '../lib/route.ts';
import { adopt, readMap } from '../lib/share.ts';
import { useStore } from '../store/store.ts';
import { Dialog, Icon, Meter } from './bits.tsx';
import { useEval } from './hooks.ts';
import { ShareDialog } from './Share.tsx';

export function Maps() {
  const { t } = useT();
  const maps = useStore((s) => s.maps), file = useRef<HTMLInputElement>(null), [bad, setBad] = useState(false);
  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4"><h1 className="text-4xl sm:text-5xl">{t('maps')}</h1><div className="flex flex-wrap gap-2"><button type="button" className="key" onClick={() => file.current?.click()}><Icon name="file" />{t('openMapFile')}</button><a className="key go" href={href('new')}><Icon name="plus" />{t('newMap')}</a></div></div>
      <input ref={file} type="file" accept="application/json,.json" className="hidden" data-testid="map-file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then((raw) => { const got = readMap(raw); setBad(!got); if (got) { const own = adopt(got); useStore.getState().addMap(own); go('map', own.id); } }); }} />
      {bad && <p role="alert" className="mb-5 text-warn">{t('sharedBad')}</p>}
      <ul className="flex flex-col gap-4">{Object.values(maps).sort((a, b) => b.updatedAt - a.updatedAt).map((m, i) => <Row key={m.id} map={m} hue={i % 8} />)}</ul>
    </div>
  );
}
function Row({ map, hue }: { map: SkillMap; hue: number }) {
  const { t, name, lang } = useT();
  const ev = useEval(map);
  const [ask, setAsk] = useState(false), [share, setShare] = useState(false);
  const total = Object.keys(map.nodes).length - 1, done = [...ev.nodes].filter(([id, e]) => id !== map.rootId && e.crowns > 0).length, pct = ev.nodes.get(map.rootId)!.pct;
  return (
    <li data-hue={hue} className="sheet relative flex flex-wrap items-center gap-x-6 gap-y-4 p-5">
      <a href={href('map', map.id)} className="min-w-56 flex-1"><h2 className="text-2xl hover:underline max-sm:pr-9">{name(map.title)}</h2><p className="text-muted">{t(`source_${map.source}`)}, {t('doneOf', { a: done, b: total })}</p>
        <div className="mt-3 flex items-center gap-3"><div className="flex-1"><Meter value={pct} label={t('progress')} fill="var(--hue)" /></div><strong>{percent(lang, pct)}</strong></div></a>
      <div className="flex flex-wrap gap-2"><button type="button" className="key small" onClick={() => go('path', map.id)}><Icon name="path" size={18} />{t('path')}</button><button type="button" className="key small" onClick={() => go('map', map.id)}><Icon name="map" size={18} />{t('map')}</button>
        <button type="button" className="key small" onClick={() => setShare(true)}><Icon name="share" size={18} />{t('share')}</button>
        <button type="button" className="key quiet max-sm:absolute max-sm:right-2 max-sm:top-2" aria-label={`${t('remove')}: ${name(map.title)}`} onClick={() => setAsk(true)}><Icon name="trash" size={20} /></button></div>
      {share && <ShareDialog map={map} onClose={() => setShare(false)} />}
      {ask && <Dialog title={t('removeMapAsk', { name: name(map.title) })} onClose={() => setAsk(false)}><div className="flex gap-3"><button type="button" className="key" onClick={() => useStore.getState().removeMap(map.id)}>{t('remove')}</button><button type="button" className="key quiet" onClick={() => setAsk(false)}>{t('cancel')}</button></div></Dialog>}
    </li>
  );
}
