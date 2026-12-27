import { xpByDay } from '../domain/game.ts';
import { comingUp, nextSteps, remainingHours } from '../domain/progress.ts';
import { ancestorsOf, childrenOf } from '../domain/tree.ts';
import type { SkillMap } from '../domain/types.ts';
import { dayText, hoursText, percent, useT } from '../i18n/index.ts';
import { href } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { Icon, Meter } from './bits.tsx';
import { Due } from './Due.tsx';
import { FriendsToday } from './FriendsToday.tsx';
import { useEval } from './hooks.ts';
import { hueOf } from './MapView.tsx';
import { StreakCard } from './Streak.tsx';
import { WeekCard } from './WeekCard.tsx';

export function Today({ map }: { map: SkillMap }) {
  const { t, name, lang } = useT();
  const ev = useEval(map);
  const events = useStore((s) => s.events);
  const steps = nextSteps(map, ev, 4);
  // A young map has few open steps: show what they lead to, so the page is never half empty.
  const later = steps.length < 4 ? comingUp(map, ev, Math.max(3, 5 - steps.length)) : [], branches = childrenOf(map, map.rootId);
  const week = xpByDay(events, 7), top = Math.max(1, ...week.map((d) => d.xp)), weekXp = week.reduce((s, d) => s + d.xp, 0);
  const pct = ev.nodes.get(map.rootId)!.pct, where = map.rootId;
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 px-4 pb-24 pt-6 sm:px-8 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section>
        <h1 className="text-4xl leading-tight sm:text-5xl">{t('focusTitle')}</h1>
        <p className="mb-7 mt-2 max-w-xl text-lg text-muted">{steps.length ? t('focusLead') : t('focusDone')}</p>
        <ul className="flex flex-col gap-4">
          {steps.map((n) => {
            const e = ev.nodes.get(n.id)!, up = ancestorsOf(map, n.id).slice(1).map((a) => name(a.title)).join(' › ');
            return <li key={n.id}><a data-hue={hueOf(map, where, n.id)} href={href('map', map.id, n.parentId === map.rootId || !n.parentId ? undefined : n.parentId)}
              className="group flex items-center gap-5 rounded-3xl bg-raise p-4 shadow-[inset_0_-5px_var(--high)] transition hover:bg-high active:translate-y-0.5 sm:p-5">
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-(--hue) font-black text-(--face-ink) shadow-[0_6px_var(--deep)]">{e.pct > 0 && e.status !== 'review' ? `${e.pct}%` : <Icon name={e.status === 'review' ? 'again' : 'play'} size={28} />}</span>
              <span className="min-w-0 flex-1"><strong className="block text-xl leading-snug">{name(n.title)}</strong><span className="block truncate text-muted">{e.status === 'review' ? t('st_review') : up}</span></span>
              <span className="hidden shrink-0 font-bold text-muted sm:block">{hoursText(t, n.hours)}</span></a></li>;
          })}
        </ul>
        {later.length > 0 && <><h2 className="mb-3 mt-9 text-2xl">{t('todayLater')}</h2>
          <ol className="flex flex-col">{later.map((n) => <li key={n.id}><a href={href('map', map.id, n.parentId === map.rootId || !n.parentId ? undefined : n.parentId)} data-hue={hueOf(map, where, n.id)} className="flex items-center gap-4 rounded-2xl px-3 py-2.5 hover:bg-raise">
            <span className="grid size-10 shrink-0 place-items-center rounded-full border-[3px] border-(--deep) text-(--hue)"><Icon name="lock" size={18} /></span>
            <span className="min-w-0 flex-1"><strong className="block leading-snug">{name(n.title)}</strong><span className="block truncate text-sm text-muted">{ancestorsOf(map, n.id).slice(1).map((a) => name(a.title)).join(' › ')}</span></span>
            <span className="sr-only">{t('st_locked')}</span><span className="hidden shrink-0 text-sm font-bold text-muted sm:block">{hoursText(t, n.hours)}</span></a></li>)}</ol></>}
        {branches.length > 1 && <><h2 className="mb-3 mt-9 text-2xl">{t('todayBranches')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">{branches.map((n) => {
            const e = ev.nodes.get(n.id)!;
            return <li key={n.id}><a href={href('map', map.id, n.id)} data-hue={hueOf(map, where, n.id)} className="flex h-full flex-col justify-between gap-3 rounded-2xl bg-raise p-4 shadow-[inset_0_-4px_var(--high)] transition hover:bg-high">
              <span className="flex items-start gap-3"><i aria-hidden className="mt-1.5 size-3 shrink-0 rounded-full bg-(--hue)" /><strong className="min-w-0 flex-1 leading-snug">{name(n.title)}</strong>
                {e.status === 'locked' ? <span role="img" aria-label={t('st_locked')} className="text-muted"><Icon name="lock" size={18} /></span> : <span className="font-extrabold tabular-nums">{percent(lang, e.pct)}</span>}</span>
              <span className="meter block !h-2" aria-hidden><i style={{ width: `${e.pct}%`, background: 'var(--hue)' }} /></span></a></li>;
          })}</ul></>}
      </section>
      <aside className="flex flex-col gap-9 lg:pt-3">
        <StreakCard />
        <section><h2 className="text-2xl">{name(map.title)}</h2>
          <div className="my-3 flex items-center gap-3"><div className="flex-1"><Meter value={pct} label={t('progress')} /></div><strong>{percent(lang, pct)}</strong></div>
          <Due due={map.due} left={remainingHours(map, ev)} />{!map.due && pct < 100 && <a className="font-bold text-muted underline underline-offset-4 hover:text-ink" href={href('growth')}>{t('dueSet')}</a>}
          <div className="mt-4 flex flex-col gap-2.5"><a className="key go" href={href('path', map.id)}><Icon name="path" />{t('continuePath')}</a><a className="key" href={href('map', map.id)}><Icon name="map" />{t('openMap')}</a></div></section>
        {pct < 100 && <WeekCard map={map} ev={ev} />}
        <section><div className="mb-3 flex items-baseline justify-between"><h2 className="text-lg">{t('lastWeek')}</h2><strong>{t('xpTotal', { n: weekXp })}</strong></div>
          <div className="flex h-24 items-end gap-2" role="img" aria-label={`${t('lastWeek')}: ${t('xpTotal', { n: weekXp })}`}>{week.map((d) => <span key={d.day.toDateString()} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5 text-xs font-bold text-muted" title={t('xpTotal', { n: d.xp })}><i className="block w-full max-w-7 rounded-t-md" style={{ height: `${Math.max(4, (d.xp / top) * 72)}px`, background: d.xp ? 'var(--go)' : 'var(--track)' }} />{dayText(lang, d.day)}</span>)}</div>
          <p className="mt-3 text-sm text-muted">{t('restNote')}</p></section>
        <FriendsToday />
      </aside>
    </div>
  );
}
