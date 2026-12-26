import { useMemo, useState, type ReactNode } from 'react';
import { levelOf } from '../domain/game.ts';
import { LINKS, type Card } from '../domain/profile.ts';
import { streakOf } from '../domain/streak.ts';
import { dateText, numberText, percent, useT } from '../i18n/index.ts';
import { Icon, Meter, type IconName } from './bits.tsx';
import { Avatar } from './Avatar.tsx';
import { Medal } from './Badges.tsx';
import { Days } from './Streak.tsx';

const LINK_ICON: Record<(typeof LINKS)[number], IconName> = { cv: 'file', linkedin: 'friends', portfolio: 'globe', github: 'branch' };

/** The same page for oneself and for friends: who this is, how it is going, and everything they learned. */
export function ProfileCard({ card, handle, empty, children }: { card: Card; handle?: string | undefined; empty?: ReactNode; children?: ReactNode }) {
  const { t, name, lang } = useT();
  const [all, setAll] = useState(false);
  const days = useMemo(() => new Set(card.days), [card.days]), s = streakOf(days), title = card.name || (handle ? `@${handle}` : t('noName'));
  const links = LINKS.filter((k) => card.links[k]), stats = [[levelOf(card.xp).level, t('statLevel')], [card.done, t('statDone')], [s.current, t('statStreak')], [Math.max(card.best, s.best), t('statBest')]] as const;
  const groups = card.maps.map((m, i) => ({ m, i, skills: card.skills.filter((x) => x.map === i) })).filter((g) => g.skills.length);
  return (
    <div className="flex flex-col gap-9">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-4"><Avatar name={title} size={88} />
        <div className="min-w-0 flex-1 basis-64"><h1 className="break-words text-3xl sm:text-4xl">{title}</h1>{handle && card.name && <p className="font-bold text-muted">@{handle}</p>}{card.bio && <p className="mt-1 max-w-xl text-lg">{card.bio}</p>}
          {!card.bio && !links.length && empty}
          {links.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{links.map((k) => <a key={k} className="key small" href={card.links[k]} target="_blank" rel="noreferrer nofollow ugc"><Icon name={LINK_ICON[k]} size={18} />{t(`link_${k}`)}</a>)}</div>}</div>
        {children}</header>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{stats.map(([n, text], i) => <div key={text} className="sheet flex flex-col-reverse items-start p-4"><dt className="text-sm font-bold text-muted">{text}</dt><dd className="flex items-center gap-2 text-3xl font-black tabular-nums">{i === 2 && <span className={s.today ? 'text-gold' : 'text-muted'}><Icon name="flame" size={26} /></span>}{numberText(lang, n)}</dd></div>)}</dl>
      <section><h2 className="mb-3 text-xl">{t('lastDays')}</h2><div className="max-w-xl"><Days rows={[{ name: title, days, color: 'var(--gold)' }]} /></div></section>
      {card.badges.length > 0 && <section><h2 className="mb-4 text-xl">{t('badges')}</h2><ul className="flex flex-wrap gap-x-6 gap-y-4">{card.badges.map((b) => <li key={b.id} className="flex items-center gap-3"><Medal {...b} /><strong className="leading-tight">{t(`b_${b.id}`)}</strong></li>)}</ul></section>}
      {card.maps.length > 0 && <section><h2 className="mb-4 text-xl">{t('mapsNav')}</h2><ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{card.maps.map((m, i) => <li key={i} data-hue={i % 8}><div className="mb-1.5 flex justify-between gap-3 font-extrabold"><span className="min-w-0 truncate">{name(m.title)}</span><span className="shrink-0 tabular-nums">{percent(lang, m.pct)}</span></div><Meter value={m.pct} label={name(m.title)} fill="var(--hue)" /></li>)}</ul></section>}
      {card.recent.length > 0 && <section><h2 className="mb-3 text-xl">{t('learningNow')}</h2><ul className="divide-y divide-line">{card.recent.slice(0, 6).map((r, i) => <li key={i} className="flex items-baseline gap-4 py-2"><time className="w-16 shrink-0 text-sm text-muted">{dateText(lang, new Date(`${r.day}T12:00`))}</time><strong className="min-w-0 flex-1 truncate">{name(r.title)}</strong><span className="shrink-0 text-sm text-muted">{t(`ev_${r.kind}`)}</span></li>)}</ul></section>}
      <section><h2 className="mb-4 text-xl">{t('allSkills')}</h2>
        {groups.length ? <div className="flex flex-col gap-6">{groups.map(({ m, i, skills }) => <div key={i} data-hue={i % 8}><h3 className="mb-2.5">{name(m.title)} <span className="text-muted">{skills.length}</span></h3>
          <ul className="flex flex-wrap gap-2">{(all ? skills : skills.slice(0, 24)).map((x, j) => <li key={j} className="flex items-center gap-1.5 rounded-xl border-2 border-(--hue) px-3 py-1 font-bold">{name(x.title)}{x.crowns > 1 && <span className="flex items-center text-gold" role="img" aria-label={t('crownsOf', { n: x.crowns })}><Icon name="crown" size={15} />{x.crowns}</span>}</li>)}</ul></div>)}
          {groups.some((g) => g.skills.length > 24) && <button type="button" className="key small self-start" onClick={() => setAll(!all)}>{t(all ? 'showLess' : 'showAll')}</button>}</div> : <p className="text-muted">{t('skillsNone')}</p>}</section>
    </div>
  );
}
