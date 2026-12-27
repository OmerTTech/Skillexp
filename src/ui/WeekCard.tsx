import { useMemo } from 'react';
import type { MapEval } from '../domain/progress.ts';
import type { SkillMap, SkillNode } from '../domain/types.ts';
import { weekPlan } from '../domain/week.ts';
import { timeText, useT } from '../i18n/index.ts';
import { href } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { Icon } from './bits.tsx';

const CHOICES = [3, 5, 8, 12, 20], SHOWN = 8;

/** Which skills fit into the hours a person has this week. */
export function WeekCard({ map, ev }: { map: SkillMap; ev: MapEval }) {
  const { t, name } = useT();
  const progress = useStore((s) => s.progress[map.id]);
  const weekly = map.weeklyHours, week = useMemo(() => (weekly ? weekPlan(map, ev, progress ?? {}, weekly) : undefined), [map, ev, progress, weekly]);
  if (!week) return (
    <section data-testid="week"><h2 className="mb-2 text-2xl">{t('weekTitle')}</h2><p className="mb-3 text-muted">{t('weekAsk')}</p>
      <div className="flex flex-wrap gap-2">{CHOICES.map((h) => <button key={h} type="button" className="key small" onClick={() => useStore.getState().patchMap(map.id, { weeklyHours: h })}>{t('hoursOne', { a: h })}</button>)}</div></section>
  );
  const all = week.done.length + week.next.length;
  if (!all) return null;
  const row = (n: SkillNode, done: boolean) => <li key={n.id}><a href={href('map', map.id, n.parentId && n.parentId !== map.rootId ? n.parentId : undefined)} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-raise">
    <span className={`grid size-6 shrink-0 place-items-center rounded-full ${done ? 'bg-gold text-[#2f2203]' : 'border-[3px] border-line'}`}>{done && <Icon name="check" size={15} />}</span>
    <span className={`min-w-0 flex-1 font-bold leading-snug ${done ? 'text-muted' : ''}`}>{name(n.title)}{done && <span className="sr-only">, {t('st_completed')}</span>}</span></a></li>;
  const room = Math.max(3, SHOWN - week.done.length);
  return (
    <section data-testid="week"><div className="flex items-baseline justify-between gap-3"><h2 className="text-2xl">{t('weekTitle')}</h2><strong className="tabular-nums">{week.done.length} / {all}</strong></div>
      <p className="mb-3 mt-1 text-sm text-muted">{t('weekHours', { n: weekly!, a: week.hours })}{week.minutes > 0 && ` ${t('weekSpent', { t: timeText(t, week.minutes) })}`} <a className="font-bold underline underline-offset-4 hover:text-ink" href={href('growth')}>{t('weekChange')}</a></p>
      <ul className="-mx-2 flex flex-col">{week.done.slice(-SHOWN).map((n) => row(n, true))}{week.next.slice(0, room).map((n) => row(n, false))}</ul>
      {!week.next.length && <p className="mt-2 text-sm font-bold">{t('weekDone')}</p>}
      {week.next.length > room && <p className="mt-1 text-sm font-bold text-muted">{t('weekMore', { n: week.next.length - room })}</p>}
    </section>
  );
}
