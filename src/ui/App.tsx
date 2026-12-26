import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { levelOf, totalXp } from '../domain/game.ts';
import { numberText, useT } from '../i18n/index.ts';
import { href, useRoute, type Page } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { ACCOUNTS, useAccount } from '../sync/account.ts';
import { useWaiting } from '../sync/friends.ts';
import { Dialog, Icon } from './bits.tsx';
import { useMapFor } from './hooks.ts';
import { LangPicker } from './Lang.tsx';
import { MapView } from './MapView.tsx';
import { NewMap } from './NewMap.tsx';
import { Shared } from './Share.tsx';
import { Flame, useStreak } from './Streak.tsx';
import { Today } from './Today.tsx';

const PathView = lazy(() => import('./PathView.tsx').then((m) => ({ default: m.PathView })));
const Growth = lazy(() => import('./Growth.tsx').then((m) => ({ default: m.Growth })));
const Maps = lazy(() => import('./Maps.tsx').then((m) => ({ default: m.Maps })));
const Settings = lazy(() => import('./Settings.tsx').then((m) => ({ default: m.Settings })));
const Friends = lazy(() => import('./Friends.tsx').then((m) => ({ default: m.Friends })));
const Profile = lazy(() => import('./Profile.tsx').then((m) => ({ default: m.Profile })));
type Entry = Exclude<Page, 'new' | 'share'>;
const NAV: Entry[] = ['today', 'map', 'path', 'growth', 'friends', 'profile', 'maps', 'settings'];
/** A phone has room for five and a door to the rest. */
const SHORT: Entry[] = ['today', 'map', 'path', 'friends', 'profile'], REST: Entry[] = ['growth', 'maps', 'settings'];

export function App() {
  const { t, lang } = useT();
  const route = useRoute();
  const ready = useStore((s) => s.ready), unreadable = useStore((s) => s.unreadable), theme = useStore((s) => s.settings.theme), motion = useStore((s) => s.settings.motion), hasMaps = useStore((s) => Object.keys(s.maps).length > 0);
  const map = useMapFor(route.mapId), guest = useAccount((a) => ACCOUNTS && a.state === 'out');
  const xp = useStore((s) => totalXp(s.events)), lv = levelOf(xp), streak = useStreak(), waiting = useWaiting(), [more, setMore] = useState(false);
  // The back button of a phone changes the page too.
  useEffect(() => setMore(false), [route.page]);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const light = theme === 'light' || (theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = light ? 'light' : 'dark';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#e9eefa' : '#1b2033');
    };
    apply(); mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => { document.documentElement.dataset.motion = motion; }, [motion]);
  useEffect(() => { if (map) useStore.getState().touch(map.id); }, [map]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLElement && e.target.closest('input, textarea'))) { e.preventDefault(); useStore.getState().undo(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  if (!ready) return <p className="grid h-full place-items-center text-muted">{t('loading')}</p>;

  const crash = <div className="p-6 sm:p-10"><h1 className="mb-2 text-3xl">{t('crashTitle')}</h1><p className="mb-5 text-muted">{t('crashHint')}</p><button type="button" className="key go" onClick={() => location.reload()}>{t('crashAgain')}</button></div>;
  if (unreadable) return crash;

  const free = ['settings', 'new', 'friends', 'profile', 'share'].includes(route.page);
  const page = !hasMaps && !free ? <NewMap first />
    : route.page === 'new' ? <NewMap first={!hasMaps} />
    : route.page === 'share' ? <Shared key={route.mapId} code={route.mapId ?? ''} />
    : route.page === 'friends' ? <Friends />
    : route.page === 'profile' ? <Profile handle={route.mapId} />
    : route.page === 'settings' ? <Settings />
    : route.page === 'maps' ? <Maps />
    : !map ? <div className="p-10"><p className="mb-4 text-xl">{t('notFound')}</p><a className="key" href={href('maps')}>{t('maps')}</a></div>
    : route.page === 'map' ? <MapView key={map.id} map={map} nodeId={route.nodeId} />
    : route.page === 'path' ? <PathView key={`${map.id}${route.nodeId}`} map={map} nodeId={route.nodeId} />
    : route.page === 'growth' ? <Growth map={map} />
    : <Today map={map} />;
  const link = (p: Entry) => (p === 'map' || p === 'path') && map ? href(p, map.id) : href(p);
  const enter = <a href={href('settings')} className="key small shrink-0 whitespace-nowrap">{t('signIn')}</a>;
  const chip = <a href={href('growth')} aria-label={`${t('level', { n: lv.level })}, ${t('xpTotal', { n: numberText(lang, xp) })}, ${streak.current ? t('streak', { n: streak.current }) : t('streakNone')}`} className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full bg-raise py-1 pl-1 pr-3.5 font-extrabold"><span className="grid size-9 place-items-center rounded-full bg-gold text-[#2f2203] shadow-[inset_0_-3px_var(--gold-deep)] short:size-8">{lv.level}</span><span className="max-[400px]:hidden">{t('xpTotal', { n: numberText(lang, xp) })}</span><Flame n={streak.current} on={streak.today} size={18} /></a>;
  const dot = waiting > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-gold px-1 text-xs font-black text-[#2f2203]"><span className="sr-only">{t('friendRequests')}: </span>{waiting}</span>;

  return (
    <div className="flex h-dvh flex-col wide:flex-row">
      <header className="flex items-center justify-between gap-2 px-3 py-2 wide:hidden"><a href={href('today')} className="flex items-center gap-2 text-xl font-black"><img src="./logo.svg" alt="" width={36} height={26} />Skillexp</a><div className="flex items-center"><LangPicker compact />{guest && !xp ? enter : chip}</div></header>
      <aside className="hidden w-56 shrink-0 flex-col gap-1.5 overflow-y-auto border-r-2 border-line p-4 wide:flex short:gap-1 short:px-3 short:py-2">
        <a href={href('today')} className="mb-4 flex items-center gap-3 px-2 pt-1 text-2xl font-black short:mb-1 short:text-xl"><img src="./logo.svg" alt="" width={48} height={34} className="short:w-9" />Skillexp</a>
        <nav aria-label={t('mainMenu')} className="flex flex-col gap-1 short:gap-0">{NAV.map((p) => <a key={p} className="nav-item" href={link(p)} aria-current={route.page === p ? 'page' : undefined}><Icon name={p} />{t(p)}{p === 'friends' && <span className="ml-auto">{dot}</span>}</a>)}</nav>
        <a className="key go mt-3 short:mt-1 short:min-h-9 short:shrink-0 short:py-1" href={href('new')}><Icon name="plus" />{t('newMap')}</a>
        <div className="mt-auto flex flex-col items-start gap-1.5 pt-2 short:gap-0.5 short:pt-1">{guest && enter}<div className="flex flex-col items-start gap-1.5 short:w-full short:flex-row short:items-center short:justify-between short:gap-0">{chip}<LangPicker up /></div></div>
      </aside>
      <main className={`relative min-h-0 min-w-0 flex-1 ${route.page === 'map' && map && hasMaps ? 'overflow-hidden' : route.page === 'path' && map && hasMaps ? '' : 'overflow-y-auto'}`}><Suspense fallback={<p className="p-10 text-muted">{t('loading')}</p>}><Safe key={route.page} fallback={crash}>{page}</Safe></Suspense></main>
      <nav aria-label={t('mainMenu')} className="grid grid-cols-6 border-t-2 border-line bg-bg pb-[env(safe-area-inset-bottom)] wide:hidden">{SHORT.map((p) => <a key={p} className="tab" href={link(p)} aria-current={route.page === p ? 'page' : undefined}><span className="relative"><Icon name={p} />{p === 'friends' && dot && <span className="absolute -right-3 -top-1.5">{dot}</span>}</span><span className="max-w-full truncate px-0.5">{t(p)}</span></a>)}
        <button type="button" className="tab" aria-current={REST.includes(route.page as Entry) ? 'page' : undefined} onClick={() => setMore(true)}><Icon name="more" /><span className="max-w-full truncate px-0.5">{t('more')}</span></button></nav>
      {more && <Dialog title={t('mainMenu')} onClose={() => setMore(false)}><nav className="flex flex-col gap-1" onClick={() => setMore(false)}>{REST.map((p) => <a key={p} className="nav-item" href={link(p)} aria-current={route.page === p ? 'page' : undefined}><Icon name={p} />{t(p)}</a>)}<a className="key go mt-3" href={href('new')}><Icon name="plus" />{t('newMap')}</a></nav></Dialog>}
      <ToastBar />
    </div>
  );
}

/** One broken page must not take the menu and the other pages with it. */
class Safe extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function ToastBar() {
  const { t } = useT();
  const toast = useStore((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => useStore.getState().dismiss(toast.id), toast.undo ? 6500 : 3500);
    return () => clearTimeout(id);
  }, [toast]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-14 z-40 flex justify-center px-4 wide:bottom-6 wide:top-auto">
      {toast && <div key={toast.id} className="rise pointer-events-auto flex items-center gap-4 rounded-2xl bg-ink py-2.5 pl-5 pr-3 font-extrabold text-bg shadow-xl">
        <span>{t(`t_${toast.kind}`, { n: toast.count ?? 0 })}{!!toast.xp && <span className="ml-3 rounded-lg bg-gold px-2 py-0.5 text-[#2f2203]">+{toast.xp} XP</span>}</span>
        {toast.undo && <button type="button" className="rounded-xl px-3 py-1.5 underline underline-offset-4 hover:opacity-75" onClick={() => useStore.getState().undo()}>{t('undo')}</button>}</div>}
    </div>
  );
}
