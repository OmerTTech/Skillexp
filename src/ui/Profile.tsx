import { useEffect, useMemo, useState } from 'react';
import { cardOf, LINKS, NO_PROFILE, webAddress, type Card, type LinkKind } from '../domain/profile.ts';
import { useT } from '../i18n/index.ts';
import { siteAddress, useCopy } from '../lib/device.ts';
import { href } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { ACCOUNTS, CloudError, useAccount } from '../sync/account.ts';
import { askFriend, friendProblem, loadFriends, saveHandle, seeProfile, useFriends } from '../sync/friends.ts';
import { Dialog, Field, Icon } from './bits.tsx';
import { ProfileCard } from './ProfileCard.tsx';

const frame = 'mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10';
export const Profile = ({ handle }: { handle?: string | undefined }) => {
  const mine = useFriends((f) => f.me?.handle);
  return !handle || handle === mine ? <Mine /> : <Theirs key={handle} handle={handle.toLowerCase()} />;
};

function Mine() {
  const { t } = useT();
  const { maps, progress, events, chests, profile } = useStore(), me = useFriends((f) => f.me);
  const card = useMemo(() => cardOf({ maps, progress, events, chests, profile }, false), [maps, progress, events, chests, profile]);
  const [editing, setEditing] = useState(false), [copied, copy] = useCopy();
  return (
    <div className={frame}>
      <ProfileCard card={card} handle={me?.handle} empty={<p className="mt-1 max-w-xl text-muted">{t('profileAdd')}</p>}>
        <div className="flex flex-wrap gap-2"><button type="button" className="key small go" onClick={() => setEditing(true)}>{t('profileEdit')}</button>
          {me && <button type="button" className="key small" onClick={() => copy(`${siteAddress()}#/profile/${me.handle}`)}><Icon name={copied ? 'check' : 'link'} size={18} />{t(copied ? 'copied' : 'profileLink')}</button>}</div>
      </ProfileCard>
      {editing && <Edit onClose={() => setEditing(false)} />}
    </div>
  );
}

function Edit({ onClose }: { onClose(): void }) {
  const { t, name } = useT();
  const p = useStore((s) => s.profile) ?? NO_PROFILE, maps = useStore((s) => s.maps), me = useFriends((f) => f.me), signedIn = useAccount((a) => a.state === 'in');
  const [who, setWho] = useState(p.name), [bio, setBio] = useState(p.bio), [links, setLinks] = useState<Partial<Record<LinkKind, string>>>(p.links), [hide, setHide] = useState(p.hide), [open, setOpen] = useState(me?.open ?? false), [handle, setHandle] = useState(me?.handle ?? '');
  const [tried, setTried] = useState(false), [problem, setProblem] = useState<'handleTaken' | 'handleHint' | 'f_failed'>(), [busy, setBusy] = useState(false);
  const bad = (k: LinkKind) => !!links[k]?.trim() && !webAddress(links[k]);
  const save = async () => {
    setTried(true); setProblem(undefined);
    if (LINKS.some(bad)) return;
    useStore.getState().saveProfile({ name: who.trim().slice(0, 60), bio: bio.trim().slice(0, 400), hide, links: Object.fromEntries(LINKS.flatMap((k) => { const url = webAddress(links[k] ?? ''); return url ? [[k, url]] : []; })) });
    if (signedIn && handle.trim()) {
      if (!/^@?[a-z0-9_]{3,20}$/i.test(handle.trim())) { setProblem('handleHint'); return; }
      setBusy(true);
      try { await saveHandle(handle, open); } catch (e) { setBusy(false); setProblem(e instanceof CloudError && e.message === 'taken' ? 'handleTaken' : 'f_failed'); return; }
    }
    onClose();
  };
  return (
    <Dialog title={t('profileEdit')} onClose={onClose}><form className="flex flex-col gap-5" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Field label={t('yourName')}><input value={who} maxLength={60} autoComplete="name" onChange={(e) => setWho(e.target.value)} /></Field>
      <Field label={t('bio')}><textarea rows={2} value={bio} maxLength={400} placeholder={t('bioHint')} onChange={(e) => setBio(e.target.value)} /></Field>
      {LINKS.map((k) => <div key={k}><Field label={t(`link_${k}`)} {...(k === 'cv' ? { hint: t('linkCvHint') } : {})}><input type="url" inputMode="url" value={links[k] ?? ''} placeholder={{ cv: 'https://drive.google.com/…', linkedin: 'linkedin.com/in/…', portfolio: 'https://…', github: 'github.com/…' }[k]} aria-invalid={tried && bad(k)} onChange={(e) => setLinks({ ...links, [k]: e.target.value })} /></Field>{tried && bad(k) && <p role="alert" className="mt-1 text-sm text-warn">{t('linkBad')}</p>}</div>)}
      {ACCOUNTS && signedIn && <><Field label={t('handle')} hint={`${t('handleWhy')} ${t('handleHint')}`}><input value={handle} maxLength={21} autoCapitalize="none" autoComplete="off" spellCheck={false} onChange={(e) => setHandle(e.target.value)} /></Field>
        <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5" checked={open} onChange={(e) => setOpen(e.target.checked)} />{t('openProfile')}</label>
        {Object.keys(maps).length > 0 && <fieldset><legend className="mb-2 font-extrabold">{t('showMaps')}</legend><div className="flex flex-col gap-2">{Object.values(maps).map((m) => <label key={m.id} className="flex items-center gap-3"><input type="checkbox" checked={!hide.includes(m.id)} onChange={(e) => setHide(e.target.checked ? hide.filter((x) => x !== m.id) : [...hide, m.id])} />{name(m.title)}</label>)}</div></fieldset>}
        <p className="text-sm text-muted">{t('seenBy')}</p></>}
      {problem && <p role="alert" className="text-warn">{t(problem)}</p>}
      <div className="flex gap-3"><button className="key go" disabled={busy}>{t('save')}</button><button type="button" className="key quiet" onClick={onClose}>{t('cancel')}</button></div>
    </form></Dialog>
  );
}

function Theirs({ handle }: { handle: string }) {
  const { t } = useT();
  const signedIn = useAccount((a) => a.state), friend = useFriends((f) => f.people.find((p) => p.handle === handle)), me = useFriends((f) => f.me);
  const [found, setFound] = useState<Card | 'none' | 'failed'>(), [note, setNote] = useState<string>();
  useEffect(() => {
    let on = true;
    if (!ACCOUNTS) { setFound('none'); return; }
    if (signedIn === 'checking') return;
    void loadFriends();
    seeProfile(handle).then((r) => on && setFound(r?.card ?? 'none'), () => on && setFound('failed'));
    return () => { on = false; };
  }, [handle, signedIn, friend?.state]);
  const ask = async () => { try { setNote(t(await askFriend(handle) === 'friend' ? 'friendNow' : 'friendAsked')); } catch (e) { setNote(t(friendProblem(e))); } };
  const action = !ACCOUNTS || friend?.state === 'friend' ? null : friend?.state === 'asked' ? <p className="font-extrabold text-muted">{t('waitingAnswer')}</p>
    : signedIn === 'out' ? <a className="key small go" href={href('settings')}>{t('signIn')}</a> : !me ? <a className="key small go" href={href('friends')}>{t('friendAdd')}</a> : <button type="button" className="key small go" onClick={() => void ask()}>{t(friend ? 'accept' : 'friendAsk')}</button>;
  return (
    <div className={frame}>
      <a className="mb-6 inline-block font-extrabold text-muted hover:text-ink" href={href('friends')}>‹ {t('friends')}</a>
      {found === undefined ? <p className="text-muted">{t('loading')}</p> : typeof found === 'string' ? <><p className="mb-5 max-w-xl text-xl">{found === 'failed' ? t('f_failed') : t('profileClosed', { name: handle })}</p>{action}</> : <ProfileCard card={found} handle={handle}>{action}</ProfileCard>}
      {note && <p role="status" className="mt-5 font-extrabold">{note}</p>}
    </div>
  );
}
