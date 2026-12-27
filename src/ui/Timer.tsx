import { useEffect, useState } from 'react';
import { useT, timeText } from '../i18n/index.ts';
import { href } from '../lib/route.ts';
import { elapsed, LONG, startTimer, stopTimer, useTimer } from '../lib/timer.ts';
import { useStore } from '../store/store.ts';
import { Dialog, Icon } from './bits.tsx';

const clock = (min: number) => { const s = Math.floor(min * 60), h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`; };
function useClock(on: boolean) {
  const [, tick] = useState(0);
  useEffect(() => { if (!on) return undefined; const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, [on]);
}

/** Shown on every page while the timer runs, so nobody forgets it. */
export function TimerBar() {
  const { t, name } = useT();
  const now = useTimer((s) => s.now), node = useStore((s) => (now ? s.maps[now.mapId]?.nodes[now.nodeId] : undefined)), ready = useStore((s) => s.ready);
  const [ask, setAsk] = useState<number>();
  useClock(!!now);
  // The map was deleted while the timer ran.
  useEffect(() => { if (ready && now && !node) stopTimer(0); }, [ready, now, node]);
  if (!now || !node) return null;
  const min = elapsed(now), stop = () => { if (min > LONG) setAsk(LONG); else stopTimer(min); };
  return <>
    <div className="rise mx-3 mb-1 flex items-center gap-3 rounded-2xl bg-raise py-1.5 pl-3.5 pr-1.5 font-extrabold wide:mx-0 wide:mb-0 wide:mt-3 wide:shrink-0" role="group" aria-label={t('timer')} data-testid="timer">
      <a className="min-w-0 flex-1" href={href('map', now.mapId, now.nodeId)}><span className="block truncate text-sm text-muted">{name(node.title)}</span><span role="timer" className="block text-lg leading-tight tabular-nums">{clock(min)}</span></a>
      <button type="button" className="key small go" onClick={stop}>{t('timerStop')}</button>
    </div>
    {ask !== undefined && <Dialog title={t('timerLong')} onClose={() => setAsk(undefined)}>
      <label className="flex flex-wrap items-center gap-3"><span>{t('timerLongText', { t: timeText(t, Math.round(min)) })}</span><input type="number" min={0} max={1440} className="!w-28" value={ask} onChange={(e) => setAsk(Math.max(0, Math.min(1440, Number(e.target.value) || 0)))} /></label>
      <div className="mt-5 flex gap-3"><button type="button" className="key go" onClick={() => { stopTimer(ask); setAsk(undefined); }}>{t('save')}</button><button type="button" className="key quiet" onClick={() => setAsk(undefined)}>{t('cancel')}</button></div></Dialog>}
  </>;
}

/** Starts the timer for one skill, or stops the one that runs for it. */
export function TimerKey({ mapId, nodeId }: { mapId: string; nodeId: string }) {
  const { t } = useT();
  const now = useTimer((s) => s.now), here = now?.nodeId === nodeId && now.mapId === mapId;
  if (here) return null;
  return <button type="button" className="key small" onClick={() => { if (now) stopTimer(Math.min(LONG, elapsed(now))); startTimer(mapId, nodeId); }}><Icon name="clock" size={18} />{t('timerStart')}</button>;
}
