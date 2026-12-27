import { useEffect, useState } from 'react';
import { rootKey } from '../domain/tries.ts';
import type { SkillMap } from '../domain/types.ts';
import { useT } from '../i18n/index.ts';
import { href } from '../lib/route.ts';
import { borrow } from '../store/merge.ts';
import { useStore } from '../store/store.ts';
import { ACCOUNTS, useAccount } from '../sync/account.ts';
import { friendProblem, useFriends } from '../sync/friends.ts';
import { learnAlone, learnTogether, loadMates, mateMap, useTogether, type Mate } from '../sync/together.ts';
import { Avatar, hueOf } from './Avatar.tsx';
import { Dialog, Icon, Meter } from './bits.tsx';

const NOBODY: Mate[] = [];
export const useShared = (map: SkillMap) => { const root = rootKey(map); return useTogether((s) => s.roots.includes(root)); };
/** The friends who learn this map too. `watch`: this page is the one that keeps them up to date. */
export function useMates(map: SkillMap, watch = false): Mate[] {
  const root = rootKey(map), mates = useTogether((s) => s.mates[root]) ?? NOBODY, shared = useShared(map);
  const ready = useFriends((f) => !!f.me);
  useEffect(() => {
    if (!watch || !ready) return;
    const load = () => { const now = Object.values(useStore.getState().maps).find((m) => rootKey(m) === root); if (now && !document.hidden) void loadMates(now).catch((e: Error) => console.warn('[together]', e.message)); };
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [watch, ready, shared, root]);
  return mates;
}

/** What a mark on a button says: a colour and a letter, or how many friends. As text, so that an unchanged button is not drawn again. */
export const markOf = (mates: Mate[], id: string): string => {
  const who = mates.filter((m) => m.finished.has(id));
  return !who.length ? '' : who.length > 1 ? `-1${who.length}` : `${hueOf(who[0]!.name)} ${([...who[0]!.name.replace('@', '')][0] ?? '?').toLocaleUpperCase('az')}`;
};
export const markParts = (mark: string) => (mark.startsWith('-1') ? { hue: -1, text: mark.slice(2) } : { hue: Number(mark[0]), text: mark.slice(2) });

/** The mark on a stop of the path. The words for it stand in the label of the stop. */
export const Pal = ({ mark }: { mark: string }) => { if (!mark) return null; const m = markParts(mark); return <span aria-hidden data-hue={m.hue} className="pal-tag">{m.text}</span>; };

export function TogetherBox({ map }: { map: SkillMap }) {
  const { t } = useT(), account = useAccount((a) => a.state), me = useFriends((f) => f.me), state = useTogether((s) => s.state), marks = useStore((s) => s.settings.marks);
  const shared = useShared(map), mates = useMates(map, true);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  if (!ACCOUNTS || account !== 'in' || state === 'missing') return null;
  const flip = async () => {
    setBusy(true); setProblem('');
    try { await (shared ? learnAlone(map) : learnTogether(map)); } catch (e) { setProblem(t(friendProblem(e))); }
    setBusy(false);
  };
  return (
    <section><h3 className="text-lg">{t('learnTogether')}</h3><p className="mb-3 text-sm text-muted">{t('togetherWhat')}</p>
      {!me ? <a className="key small" href={href('friends')}>{t('togetherName')}</a>
        : !shared ? <button type="button" className="key small go" disabled={busy} onClick={() => void flip()}><Icon name="friends" size={18} />{t('learnTogether')}</button>
        : <>
          {mates.length ? <ul className="mb-3 flex flex-col gap-3">{mates.map((m) => <MateRow key={m.handle} map={map} mate={m} />)}</ul> : <p className="mb-3 rounded-xl bg-bg p-3.5 text-sm">{t('togetherNobody')}</p>}
          <div className="flex flex-wrap gap-2">
            {mates.length > 0 && <button type="button" className="key small" aria-pressed={marks} onClick={() => useStore.getState().set({ marks: !marks })}><Icon name={marks ? 'eye' : 'eyeOff'} size={18} />{t('togetherMarks')}</button>}
            <button type="button" className="key small" disabled={busy} onClick={() => void flip()}>{t('togetherStop')}</button></div></>}
      {problem && <p role="alert" className="mt-3 text-warn">{problem}</p>}
    </section>
  );
}

function MateRow({ map, mate }: { map: SkillMap; mate: Mate }) {
  const { t } = useT(), [theirs, setTheirs] = useState<SkillMap>();
  useEffect(() => { let on = true; mateMap(map, mate.handle).then((m) => on && setTheirs(m), () => {}); return () => { on = false; }; /* Once for every state of the friend's map. */ // eslint-disable-next-line
  }, [mate.handle, mate.mapAt]);
  const all = Object.keys(map.nodes).length - 1, done = Object.keys(map.nodes).filter((id) => id !== map.rootId && mate.finished.has(id)).length, news = theirs ? borrow(map, theirs).added : 0;
  return (
    <li className="flex flex-wrap items-center gap-3"><Avatar name={mate.name} size={38} />
      <div className="min-w-40 flex-1"><p className="flex justify-between gap-3"><strong className="truncate">{mate.name}</strong><span className="shrink-0 text-sm tabular-nums text-muted">{t('togetherDone', { a: done, b: all })}</span></p><Meter value={all ? Math.round((done / all) * 100) : 0} label={mate.name} /></div>
      {news > 0 && <button type="button" className="key small" onClick={() => useStore.getState().borrow(map.id, theirs!)}><Icon name="plus" size={18} />{t('togetherTake', { n: news })}</button>}
    </li>
  );
}

export const TogetherDialog = ({ map, onClose }: { map: SkillMap; onClose(): void }) => { const { t, name } = useT(); return <Dialog title={`${t('learnTogether')}: ${name(map.title)}`} onClose={onClose}><TogetherBox map={map} /></Dialog>; };
