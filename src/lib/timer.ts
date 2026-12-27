import { create } from 'zustand';
import { dayKey } from '../domain/week.ts';
import { useStore } from '../store/store.ts';

/** One running study timer. It lives on this device only; what it measured goes into the progress of the skill. */
export interface Running { mapId: string; nodeId: string; at: number }
const KEY = 'skillexp.timer';
/** Longer than this was most likely forgotten, so the person is asked. */
export const LONG = 180;

const read = (): Running | null => {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Running> | null;
    return r && typeof r.mapId === 'string' && typeof r.nodeId === 'string' && typeof r.at === 'number' && r.at <= Date.now() ? r as Running : null;
  } catch { return null; }
};
const write = (r: Running | null) => { try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* private window: it runs until the page is closed */ } };

export const useTimer = create<{ now: Running | null }>()(() => ({ now: read() }));
addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) useTimer.setState({ now: read() }); });

export const elapsed = (r: Running): number => Math.max(0, Date.now() - r.at) / 60_000;
export function startTimer(mapId: string, nodeId: string): void {
  const now = { mapId, nodeId, at: Date.now() };
  write(now); useTimer.setState({ now });
}
/** Saves the minutes, or throws them away with 0. */
export function stopTimer(minutes: number): void {
  const r = useTimer.getState().now;
  write(null); useTimer.setState({ now: null });
  if (r) useStore.getState().addTime(r.mapId, r.nodeId, dayKey(new Date(r.at)), Math.round(minutes));
}
