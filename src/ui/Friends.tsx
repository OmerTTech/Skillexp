import { useEffect, useMemo, useState } from 'react';
import { streakOf, together } from '../domain/streak.ts';
import { useT } from '../i18n/index.ts';
import { siteAddress, useCopy } from '../lib/device.ts';
import { go, href } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { ACCOUNTS, CloudError, useAccount } from '../sync/account.ts';
import { answerFriend, askFriend, friendProblem, loadFriends, refuseGift, saveHandle, sendMap, takeGift, useFriends, type Person } from '../sync/friends.ts';
import { learnTogether, useTogether } from '../sync/together.ts';
import { Dialog, Field, Icon } from './bits.tsx';
import { Avatar } from './Avatar.tsx';
import { Days, Flame, useStreak } from './Streak.tsx';

export function Friends() {
  const { t } = useT(), state = useAccount((a) => a.state), { me, state: loaded } = useFriends();
  useEffect(() => {
    if (state !== 'in') return;
    void loadFriends();
    const timer = setInterval(() => { if (!document.hidden) void loadFriends(); }, 45_000);
    return () => clearInterval(timer);
  }, [state]);
  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <h1 className="text-4xl sm:text-5xl">{t('friends')}</h1><p className="mb-8 mt-2 max-w-2xl text-lg text-muted">{t('friendsWhy')}</p>
      {!ACCOUNTS ? <div className="sheet max-w-xl p-5"><p className="mb-4">{t('friendsNotYet')}</p><a className="key" href={href('maps')}><Icon name="share" />{t('shareMap')}</a></div>
        : state === 'out' ? <a className="key go" href={href('settings')}>{t('signIn')}</a>
        : state === 'checking' || loaded === 'idle' ? <p className="text-muted">{t('loading')}</p>
        : loaded === 'failed' ? <><p role="alert" className="mb-4 text-warn">{t('f_failed')}</p><button type="button" className="key" onClick={() => void loadFriends()}>{t('crashAgain')}</button></>
        : me ? <Circle /> : <Choose />}
    </div>
  );
}

function Choose() {
  const { t } = useT(), known = useStore((s) => s.profile?.name ?? '');
  const [handle, setHandle] = useState(''), [name, setName] = useState(known), [problem, setProblem] = useState<'handleTaken' | 'handleHint' | 'f_failed'>(), [busy, setBusy] = useState(false);
  const save = async () => {
    if (!/^@?[a-z0-9_]{3,20}$/i.test(handle.trim())) { setProblem('handleHint'); return; }
    setBusy(true); setProblem(undefined);
    if (name.trim() !== known) useStore.getState().saveProfile({ name: name.trim() });
    try { await saveHandle(handle, false); } catch (e) { setProblem(e instanceof CloudError && e.message === 'taken' ? 'handleTaken' : 'f_failed'); }
    setBusy(false);
  };
  return (
    <form className="sheet flex max-w-xl flex-col gap-5 p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Field label={t('yourName')}><input value={name} maxLength={60} autoComplete="name" onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t('handle')} hint={`${t('handleWhy')} ${t('handleHint')}`}><input value={handle} maxLength={21} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setHandle(e.target.value)} /></Field>
      {problem && <p role="alert" className="text-warn">{t(problem)}</p>}
      <p className="text-sm text-muted">{t('seenBy')}</p>
      <button className="key go self-start" disabled={busy || !handle.trim()}>{t('save')}</button>
    </form>
  );
}

function Circle() {
  const { t, name } = useT(), { me, people, gifts } = useFriends();
  const [handle, setHandle] = useState(''), [note, setNote] = useState<{ text: string; bad?: boolean }>(), [busy, setBusy] = useState(false), [copied, copy] = useCopy(), both = useTogether((s) => s.state === 'ready');
  const run = async (work: () => Promise<string | void>) => { setBusy(true); setNote(undefined); try { const text = await work(); if (text) setNote({ text }); } catch (e) { setNote({ text: t(friendProblem(e)), bad: true }); } setBusy(false); };
  const asking = people.filter((p) => p.state === 'asks'), friends = people.filter((p) => p.state === 'friend'), asked = people.filter((p) => p.state === 'asked'), coming = gifts.filter((g) => !g.mine), going = gifts.filter((g) => g.mine);
  const who = (p: { name: string; handle: string }) => p.name || `@${p.handle}`;
  return (
    <div className="flex flex-col gap-10">
      {(asking.length > 0 || coming.length > 0) && <section><h2 className="mb-4 text-xl">{t(asking.length ? 'friendRequests' : 'mapsSent')}</h2><ul className="flex flex-col gap-3">
        {asking.map((p) => <li key={p.handle} className="sheet flex flex-wrap items-center gap-4 p-4"><Avatar name={who(p)} size={44} /><p className="min-w-32 flex-1"><strong className="block">{who(p)}</strong><span className="text-sm text-muted">@{p.handle}</span></p>
          <button type="button" className="key small go" disabled={busy} onClick={() => void run(() => answerFriend(p.handle, true))}>{t('accept')}</button><button type="button" className="key small" disabled={busy} onClick={() => void run(() => answerFriend(p.handle, false))}>{t('decline')}</button></li>)}
        {coming.map((g) => <li key={g.id} className="sheet flex flex-wrap items-center gap-4 p-4"><span className="grid size-11 place-items-center rounded-2xl bg-high"><Icon name="map" /></span><p className="min-w-32 flex-1"><strong className="block">{name(g.title)}</strong><span className="text-sm text-muted">{t('mapFrom', { name: who(g) })}, {t('skillsCount', { n: g.skills })}</span></p>
          {both && <button type="button" className="key small go" disabled={busy} onClick={() => void run(async () => { const id = await takeGift(g); await learnTogether(useStore.getState().maps[id]!); go('map', id); })}><Icon name="friends" size={18} />{t('learnTogether')}</button>}<button type="button" className={`key small ${both ? '' : 'go'}`} disabled={busy} onClick={() => void run(async () => { go('map', await takeGift(g)); })}>{t('accept')}</button><button type="button" className="key small" disabled={busy} onClick={() => void run(() => refuseGift(g))}>{t('decline')}</button></li>)}
      </ul>{both && coming.length > 0 && <p className="mt-3 text-sm text-muted"><strong>{t('learnTogether')}:</strong> {t('togetherWhat')}</p>}</section>}
      <section><h2 className="mb-3 text-xl">{t('friendAdd')}</h2>
        <form className="flex max-w-xl flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); void run(async () => { const r = await askFriend(handle); setHandle(''); return t(r === 'friend' ? 'friendNow' : 'friendAsked'); }); }}>
          <input className="!w-auto min-w-48 flex-1" aria-label={t('friendAddHint')} placeholder={t('friendAddHint')} value={handle} maxLength={21} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setHandle(e.target.value)} /><button className="key go" disabled={busy || !handle.trim()}>{t('friendAsk')}</button></form>
        {note && <p role={note.bad ? 'alert' : 'status'} className={`mt-3 font-extrabold ${note.bad ? 'text-warn' : ''}`}>{note.text}</p>}
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">{t('handle')}: <strong className="text-ink">@{me!.handle}</strong><button type="button" className="key quiet text-sm" onClick={() => copy(`${siteAddress()}#/profile/${me!.handle}`)}><Icon name={copied ? 'check' : 'link'} size={16} />{t(copied ? 'copied' : 'friendInvite')}</button></p></section>
      {friends.length ? <ul className="flex flex-col gap-5">{friends.map((p) => <Friend key={p.handle} p={p} busy={busy} run={run} />)}</ul> : <p className="text-muted">{t('friendsNone')}</p>}
      {(asked.length > 0 || going.length > 0) && <section><h2 className="mb-3 text-xl">{t('outgoing')}</h2><ul className="divide-y divide-line">
        {asked.map((p) => <li key={p.handle} className="flex flex-wrap items-center gap-x-4 py-2.5"><strong className="min-w-32 flex-1">@{p.handle}</strong><span className="text-sm text-muted">{t('waitingAnswer')}</span><button type="button" className="key quiet text-sm" disabled={busy} onClick={() => void run(() => answerFriend(p.handle, false))}>{t('takeBack')}</button></li>)}
        {going.map((g) => <li key={g.id} className="flex flex-wrap items-center gap-x-4 py-2.5"><span className="min-w-32 flex-1"><strong>{name(g.title)}</strong> <span className="text-muted">› {who(g)}</span></span><span className="flex items-center gap-1.5 text-sm text-muted">{g.taken && <Icon name="check" size={16} />}{t(g.taken ? 'takenByFriend' : 'waitingAnswer')}</span>{!g.taken && <button type="button" className="key quiet text-sm" disabled={busy} onClick={() => void run(() => refuseGift(g))}>{t('takeBack')}</button>}</li>)}
      </ul></section>}
    </div>
  );
}

function Friend({ p, busy, run }: { p: Person; busy: boolean; run(work: () => Promise<string | void>): Promise<void> }) {
  const { t, name } = useT(), mine = useStreak(), maps = useStore((s) => s.maps);
  const [dialog, setDialog] = useState<'send' | 'remove'>();
  const days = useMemo(() => new Set(p.card?.days ?? []), [p.card]), s = streakOf(days), both = streakOf(together(mine.days, days)), who = p.name || `@${p.handle}`;
  return (
    <li className="sheet p-5"><div className="flex flex-wrap items-center gap-x-4 gap-y-3"><Avatar name={who} />
      <div className="min-w-32 flex-1"><a className="text-xl font-extrabold hover:underline" href={href('profile', p.handle)}>{who}</a>
        <p className="flex items-center gap-1.5 text-muted">{s.today && <span className="text-gold"><Icon name="check" size={17} /></span>}{t(s.today ? 'learnedToday' : 'notToday')}</p></div>
      <span role="img" aria-label={t('streak', { n: s.current })} title={t('streak', { n: s.current })} className="text-xl"><Flame n={s.current} on={s.today} size={26} /></span></div>
      <div className="mt-4 max-w-xl"><Days rows={[{ name: t('you'), days: mine.days, color: 'var(--b0)' }, { name: who, days, color: 'var(--gold)' }]} /></div>
      <p className="mt-3 font-extrabold" title={t('togetherHint')}>{t('together', { n: both.current })} <span className="block text-sm font-normal text-muted">{t('togetherHint')}</span></p>
      {!!p.card?.recent.length && <p className="mt-3"><span className="text-muted">{t('learningNow')}: </span><strong>{p.card.recent.slice(0, 3).map((r) => name(r.title)).join(', ')}</strong></p>}
      <div className="mt-4 flex flex-wrap gap-2"><a className="key small" href={href('profile', p.handle)}><Icon name="profile" size={18} />{t('profile')}</a><button type="button" className="key small" disabled={!Object.keys(maps).length} onClick={() => setDialog('send')}><Icon name="send" size={18} />{t('sendMap')}</button>
        <button type="button" className="key quiet ml-auto text-sm" onClick={() => setDialog('remove')}>{t('friendRemove')}</button></div>
      {dialog === 'send' && <Dialog title={t('sendMap')} onClose={() => setDialog(undefined)}><p className="mb-4 text-muted">{t('shareWhat')}</p><div className="flex flex-col gap-2">{Object.values(maps).map((m) => <button key={m.id} type="button" className="key !justify-start" disabled={busy} onClick={() => { setDialog(undefined); void run(async () => { await sendMap(p.handle, m); return t('sentTo', { name: who }); }); }}><Icon name="map" size={20} />{name(m.title)}</button>)}</div></Dialog>}
      {dialog === 'remove' && <Dialog title={t('friendRemoveAsk', { name: who })} onClose={() => setDialog(undefined)}><div className="flex gap-3"><button type="button" className="key text-warn" onClick={() => { setDialog(undefined); void run(() => answerFriend(p.handle, false)); }}>{t('friendRemove')}</button><button type="button" className="key quiet" onClick={() => setDialog(undefined)}>{t('cancel')}</button></div></Dialog>}
    </li>
  );
}
