import { streakOf } from '../domain/streak.ts';
import { useT } from '../i18n/index.ts';
import { href } from '../lib/route.ts';
import { useFriends } from '../sync/friends.ts';
import { Avatar } from './Avatar.tsx';
import { Flame } from './Streak.tsx';

/** For the first page: who has learned today. */
export function FriendsToday() {
  const { t } = useT(), people = useFriends((f) => f.people), friends = people.filter((p) => p.state === 'friend');
  if (!friends.length) return null;
  return (
    <section><h2 className="mb-3 text-lg">{t('friendsToday')}</h2><ul className="flex flex-col gap-2.5">{friends.slice(0, 6).map((p) => { const s = streakOf(new Set(p.card?.days ?? [])), who = p.name || `@${p.handle}`; return (
      <li key={p.handle}><a className="flex items-center gap-3 rounded-2xl p-1 hover:bg-raise" href={href('friends')}><Avatar name={who} size={38} /><span className="min-w-0 flex-1"><strong className="block truncate leading-tight">{who}</strong><span className="text-sm text-muted">{t(s.today ? 'learnedToday' : 'notToday')}</span></span><Flame n={s.current} on={s.today} /></a></li>); })}</ul></section>
  );
}
