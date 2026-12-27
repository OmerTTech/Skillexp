import { useEffect, useState } from 'react';
import { childrenOf } from '../domain/tree.ts';
import type { SkillMap } from '../domain/types.ts';
import { useT } from '../i18n/index.ts';
import { giveFile, keepStorage, siteAddress, useCopy } from '../lib/device.ts';
import { go } from '../lib/route.ts';
import { adopt, mapFile, mapLink, readLink } from '../lib/share.ts';
import { useStore } from '../store/store.ts';
import { friendProblem, sendMap, useFriends } from '../sync/friends.ts';
import { Dialog, Icon } from './bits.tsx';
import { Avatar } from './Avatar.tsx';
import { TogetherBox } from './Together.tsx';

const LONG = 3500;
export function ShareDialog({ map, onClose }: { map: SkillMap; onClose(): void }) {
  const { t, name } = useT(), people = useFriends((f) => f.people).filter((p) => p.state === 'friend');
  const [link, setLink] = useState<string>(), [copied, copy] = useCopy(), [note, setNote] = useState<string>(), [sent, setSent] = useState<string[]>([]);
  useEffect(() => { let on = true; mapLink(map, siteAddress()).then((l) => on && setLink(l), () => on && setLink('')); return () => { on = false; }; }, [map]);
  const send = async (handle: string, who: string) => { setNote(undefined); try { await sendMap(handle, map); setSent((s) => [...s, handle]); setNote(t('sentTo', { name: who })); } catch (e) { setNote(t(friendProblem(e))); } };
  return (
    <Dialog title={`${t('shareMap')}: ${name(map.title)}`} onClose={onClose}><p className="mb-6 text-muted">{t('shareWhat')}</p>
      <div className="flex flex-col gap-7">
        <TogetherBox map={map} />
        {people.length > 0 && <section><h3 className="mb-3 text-lg">{t('shareFriend')}</h3><ul className="flex flex-col gap-2.5">{people.map((p) => { const who = p.name || `@${p.handle}`; return <li key={p.handle} className="flex items-center gap-3"><Avatar name={who} size={38} /><strong className="min-w-0 flex-1 truncate">{who}</strong><button type="button" className="key small" disabled={sent.includes(p.handle)} onClick={() => void send(p.handle, who)}><Icon name={sent.includes(p.handle) ? 'check' : 'send'} size={18} />{t('sendMap')}</button></li>; })}</ul>{note && <p role="status" className="mt-3 font-extrabold">{note}</p>}</section>}
        {link !== '' && <section><h3 className="text-lg">{t('shareLink')}</h3><p className="mb-3 text-sm text-muted">{t(link && link.length > LONG ? 'shareLong' : 'shareLinkHint')}</p><button type="button" className="key go" data-link={link} disabled={!link} onClick={() => copy(link!)}><Icon name={copied ? 'check' : 'link'} />{t(copied ? 'copied' : 'copyLink')}</button></section>}
        <section><h3 className="text-lg">{t('shareFile')}</h3><p className="mb-3 text-sm text-muted">{t('shareFileHint')}</p><button type="button" className="key" onClick={() => void giveFile(`${name(map.title).replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || 'skillexp'}.json`, mapFile(map))}><Icon name="file" />{t('shareFile')}</button></section>
      </div></Dialog>
  );
}

/** Opened from a link. Nothing is added before the person says so. */
export function Shared({ code }: { code: string }) {
  const { t, name } = useT();
  const [map, setMap] = useState<SkillMap | 'bad'>();
  useEffect(() => { let on = true; void readLink(code).then((m) => on && setMap(m ?? 'bad')); return () => { on = false; }; }, [code]);
  if (!map) return <p className="p-10 text-muted">{t('loading')}</p>;
  if (map === 'bad') return <div className="mx-auto max-w-2xl p-6 sm:p-10"><h1 className="mb-3 text-3xl">{t('sharedMap')}</h1><p role="alert" className="text-lg">{t('sharedBad')}</p></div>;
  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10"><p className="font-extrabold text-muted">{t('sharedMap')}</p><h1 className="mb-2 text-4xl">{name(map.title)}</h1><p className="mb-6 text-lg text-muted">{t('skillsCount', { n: Object.keys(map.nodes).length - 1 })}</p>
      <button type="button" className="key go" onClick={() => { const own = adopt(map); useStore.getState().addMap(own); keepStorage(); go('map', own.id); }}><Icon name="plus" />{t('addToMine')}</button>
      <ul className="mt-8 flex flex-col gap-3">{childrenOf(map, map.rootId).map((b, i) => <li key={b.id} data-hue={i % 8} className="border-l-4 border-(--hue) pl-4"><strong className="text-lg">{name(b.title)}</strong><span className="block text-sm text-muted">{childrenOf(map, b.id).slice(0, 6).map((c) => name(c.title)).join(', ')}</span></li>)}</ul></div>
  );
}
