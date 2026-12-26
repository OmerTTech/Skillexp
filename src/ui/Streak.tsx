import { useMemo } from 'react';
import { activeDays, lastDays, streakOf, type Streak } from '../domain/streak.ts';
import { dateText, dayText, useT } from '../i18n/index.ts';
import { useStore } from '../store/store.ts';
import { Icon } from './bits.tsx';

export function useStreak(): Streak & { days: Set<string> } {
  const events = useStore((s) => s.events);
  return useMemo(() => { const days = activeDays(events); return { days, ...streakOf(days) }; }, [events]);
}
const date = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y!, m! - 1, d!); };
/** The flame is lit once today counts. The number and the words say the same, so the colour is never alone. */
export const Flame = ({ n, on, size = 20 }: { n: number; on: boolean; size?: number }) => (
  <span className={`inline-flex items-center gap-1 font-black tabular-nums ${on ? 'text-gold' : 'text-muted'}`}><Icon name="flame" size={size} />{n}</span>
);

/** One row of days per person. A learned day is filled and ticked, an empty one is a small ring. */
export function Days({ rows, count = 14 }: { rows: { name: string; days: ReadonlySet<string>; color: string }[]; count?: number }) {
  const { lang, t } = useT(), keys = lastDays(count);
  return (
    <div className="grid items-center gap-x-1 gap-y-1.5" style={{ gridTemplateColumns: `${rows.length > 1 ? 'minmax(2.5rem,auto) ' : ''}repeat(${count}, minmax(0, 1fr))` }}>
      {rows.map((r) => <div key={r.name} className="contents" role="img" aria-label={`${r.name}: ${keys.filter((k) => r.days.has(k)).length} / ${count}`}>
        {rows.length > 1 && <span className="max-w-20 truncate pr-1 text-sm font-extrabold">{r.name}</span>}
        {keys.map((k) => { const on = r.days.has(k); return <span key={k} title={`${dateText(lang, date(k))}: ${t(on ? 'learnedToday' : 'nothingThen')}`} className="mx-auto grid aspect-square w-full max-w-6 place-items-center rounded-full" style={on ? { background: r.color, color: 'var(--face-ink)' } : { border: '2px solid var(--line)' }}>{on && <Icon name="check" size={count > 7 ? 11 : 14} />}</span>; })}
      </div>)}
      {count <= 7 && keys.map((k) => <span key={k} className="text-center text-xs font-bold text-muted">{dayText(lang, date(k))}</span>)}
    </div>
  );
}
export function StreakCard() {
  const { t } = useT(), s = useStreak();
  return (
    <section className="sheet p-5"><div className="mb-4 flex items-center gap-4"><span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${s.today ? 'bg-gold text-[#2f2203] shadow-[0_5px_var(--gold-deep)]' : 'bg-(--lock) text-(--lock-ink) shadow-[0_5px_var(--lock-deep)]'}`}><Icon name="flame" size={30} /></span>
      <div><h2 className="text-xl leading-tight">{s.current ? t('streak', { n: s.current }) : t('streakNone')}</h2><p className="text-sm text-muted">{t(s.today ? 'streakToday' : 'streakOpen')}{s.best > s.current && ` ${t('streakBest', { n: s.best })}`}</p></div></div>
      <Days count={7} rows={[{ name: t('you'), days: s.days, color: 'var(--gold)' }]} /></section>
  );
}
