import { flushSync } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PATTERNS, type Pattern } from '../domain/layout.ts';
import { nextSteps } from '../domain/progress.ts';
import { ancestorsOf, childrenOf, normalize } from '../domain/tree.ts';
import type { SkillMap, SkillNode, Status } from '../domain/types.ts';
import { numberText, percent, useT } from '../i18n/index.ts';
import { go } from '../lib/route.ts';
import { useStore } from '../store/store.ts';
import { Icon } from './bits.tsx';
import { useAssist, useEval, usePanelKeys } from './hooks.ts';
import { MapLanguage } from './MapLanguage.tsx';
import { ShareDialog } from './Share.tsx';
import { MapCanvas, type CanvasHandle } from './MapCanvas.tsx';
import { NodePanel } from './NodePanel.tsx';
import { ChatBranches } from './ChatSteps.tsx';
import { PracticeDialog } from './Practice.tsx';
import type { Mate } from '../sync/together.ts';
import { TogetherDialog, useMates, useShared } from './Together.tsx';

const NO_MATES: Mate[] = [];

/** Colour of a skill: the branch of the current centre it belongs to. */
export const hueOf = (map: SkillMap, centerId: string, id: string): number => {
  const chain = [...ancestorsOf(map, id).map((n) => n.id), id], i = chain.indexOf(centerId);
  const branch = chain[i + 1];
  return i < 0 || !branch ? -1 : childrenOf(map, centerId).findIndex((c) => c.id === branch) % 8;
};
const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input, textarea, select, dialog, [contenteditable]');

export function MapView({ map, nodeId }: { map: SkillMap; nodeId?: string | undefined }) {
  const { t, name, lang } = useT();
  const ev = useEval(map);
  const pattern = useStore((s) => s.settings.pattern);
  const focusId = nodeId && map.nodes[nodeId] ? nodeId : map.rootId;
  const [selected, setSelected] = useState(focusId);
  const [panel, setPanel] = useState(false);
  const [level, setLevel] = useState<number>();
  const [practice, setPractice] = useState<SkillNode>(), [deep, setDeep] = useState(false), [alone, setAlone] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const canvas = useRef<CanvasHandle>(null), search = useRef<HTMLInputElement>(null);
  const assist = useAssist(map);
  const selId = map.nodes[selected] ? selected : focusId;
  const maxLevel = level ?? map.levels.length - 1;
  const hint = useMemo(() => nextSteps(map, ev, 1)[0], [map, ev]);
  // Point at the next step itself, or at the branch that leads to it.
  const hintId = useMemo(() => {
    if (!hint) return undefined;
    const chain = [...ancestorsOf(map, hint.id).map((n) => n.id), hint.id], i = chain.indexOf(focusId);
    return i < 0 ? undefined : chain[Math.min(i + 2, chain.length - 1)];
  }, [map, hint, focusId]);

  // The panel waits until a second click can no longer come, so it never slides under a double-click.
  const opening = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(opening.current), []);
  const select = useCallback((id: string) => { setSelected(id); clearTimeout(opening.current); opening.current = setTimeout(() => setPanel(true), 320); }, []);
  const [wide, setWide] = useState(() => matchMedia('(min-width: 1024px)').matches);
  useEffect(() => { const mq = matchMedia('(min-width: 1024px)'), on = () => setWide(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, []);
  const covered = useMemo(() => (!panel ? { r: 0, b: 0 } : wide ? { r: 372, b: 0 } : { r: 0, b: Math.round(innerHeight * 0.5) }), [panel, wide]);
  const grow = assist.grow, aiOn = assist.on;
  const focus = useCallback((id: string) => {
    clearTimeout(opening.current);
    setSelected(id);
    const n = map.nodes[id]!;
    go('map', map.id, id === map.rootId ? undefined : id);
    if (childrenOf(map, id).length || n.leaf) return;
    // Nothing below yet: opening it is a request for its branches.
    if (aiOn) void grow(n); else setPanel(true);
  }, [map, aiOn, grow]);
  const up = useCallback(() => { const parent = map.nodes[focusId]!.parentId; if (parent) { setSelected(focusId); go('map', map.id, parent === map.rootId ? undefined : parent); } }, [map, focusId]);
  /** Selecting something that is not on the canvas moves the centre to its parent. */
  const reveal = useCallback((id: string) => {
    const chain = ancestorsOf(map, id).map((n) => n.id);
    if (map.nodes[id]!.level > maxLevel) setLevel(undefined);
    if (id !== focusId && !chain.slice(-2).includes(focusId)) go('map', map.id, chain.at(-1) === map.rootId ? undefined : chain.at(-1));
    select(id); setQuery(''); setSearching(false);
  }, [map, focusId, maxLevel, select]);

  // The field is hidden on a phone until asked for, and iOS only opens the keyboard for a focus inside the tap itself.
  const openSearch = () => { flushSync(() => setSearching(true)); search.current?.focus(); };

  usePanelKeys(() => setPanel(true));

  // The page itself goes full screen, not only the map: windows and messages would otherwise stay invisible behind it.
  // An iPhone does not allow it at all; there the map at least fills the whole page.
  const inside = useRef(false);
  const setFull = useCallback((on: boolean) => {
    setAlone(on); inside.current = false;
    if (on) { setPanel(false); setQuery(''); setSearching(false); void document.documentElement.requestFullscreen?.().catch(() => {}); }
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    // Only a way out that was not asked for here, such as Esc. The late news of an exit must not close what was opened again since.
    const change = () => { if (document.fullscreenElement) inside.current = true; else if (inside.current) { inside.current = false; setAlone(false); } };
    document.addEventListener('fullscreenchange', change);
    return () => { document.removeEventListener('fullscreenchange', change); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); return; }
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === 'Escape') { if (panel) setPanel(false); else if (alone) setFull(false); else up(); }
      else if (k === 'f') canvas.current?.fit();
      else if (k === 't') setFull(!alone);
      else if (k === 'z') canvas.current?.show(selId);
      else if (e.key === '+' || e.key === '=') canvas.current?.zoom(1.5);
      else if (e.key === '-') canvas.current?.zoom(1 / 1.5);
      else if ((e.key === 'Enter' || e.key === ' ') && e.target === document.body) { e.preventDefault(); focus(selId); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [selId, panel, up, focus, alone, setFull]);

  const found = useMemo(() => {
    const q = normalize(query);
    return q ? Object.values(map.nodes).filter((n) => normalize(name(n.title)).includes(q)).sort((a, b) => name(a.title).length - name(b.title).length).slice(0, 8) : [];
  }, [query, map.nodes, name]);
  const crumbs = [...ancestorsOf(map, focusId), map.nodes[focusId]!];
  const trail = useRef<HTMLDivElement>(null), [sharing, setSharing] = useState(false), [together, setTogether] = useState(false);
  const mates = useMates(map, true), shared = useShared(map), marks = useStore((s) => s.settings.marks), also = useCallback((who: string) => t('alsoDone', { name: who }), [t]);
  // The end of the trail says where you are, and a long name there is read from its first letter.
  useEffect(() => {
    const box = trail.current, here = box?.querySelector('[aria-current]');
    if (box && here) { box.scrollTo({ left: 9999 }); const cut = box.getBoundingClientRect().left - here.getBoundingClientRect().left; if (cut > 0) box.scrollBy({ left: -cut - 14 }); }
  }, [focusId]);
  const statusName = useCallback((s: Status) => t(`st_${s}`), [t]);

  return (
    <div className={alone ? 'fixed inset-0 z-40 overflow-hidden bg-bg' : 'relative h-full overflow-hidden'}>
        <MapCanvas ref={canvas} map={map} ev={ev} focusId={focusId} selectedId={selId} pattern={pattern} maxLevel={maxLevel} lang={lang} hintId={hintId} hintText={t('nextHint')}
          covered={covered} alone={alone} growing={assist.busy?.task === 'grow' && assist.busy.id === focusId} mates={marks ? mates : NO_MATES} also={also} label={t('mapLabel')} statusName={statusName} onSelect={select} onFocus={focus} onUp={up} />

        {/* Both rows share one box, so a long name can never push the first row under the second. */}
        {!alone && <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-col gap-2.5 sm:inset-x-4 sm:top-4" style={covered.r ? { right: covered.r + 16 } : undefined}>
        <div className="flex items-start justify-between gap-2 *:*:pointer-events-auto">
          {focusId !== map.rootId && <button type="button" className={`key small shrink-0 !px-2.5 ${searching ? 'max-sm:!hidden' : ''}`} onClick={up} aria-label={t('up')}><Icon name="up" size={20} /></button>}
          <div ref={trail} className={`${searching ? 'hidden sm:flex' : 'flex'} min-w-0 flex-1 items-center gap-1 no-bar overflow-x-auto`}>
            <nav className="flex items-center gap-1 whitespace-nowrap rounded-xl bg-raise px-3 py-2 font-extrabold">
              {crumbs.map((c, i) => <span key={c.id} className="flex items-center gap-1">{i > 0 && <span aria-hidden className="text-muted">›</span>}
                {i === crumbs.length - 1 ? <span aria-current="location">{name(c.title)}</span> : <button type="button" title={name(c.title)} className="max-w-28 truncate text-muted hover:text-ink sm:max-w-44" onClick={() => focus(c.id)}>{name(c.title)}</button>}</span>)}
            </nav>
          </div>
          <div className={`flex gap-2 ${searching ? 'flex-1 sm:flex-none' : 'shrink-0'}`}>
            <span className={`relative ${searching ? 'hidden sm:block' : ''}`}><span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl bg-raise sm:hidden"><Icon name="map" size={20} /></span>
            <select className="!h-10 !w-11 !border-0 !bg-raise !p-0 font-bold !text-transparent sm:!h-auto sm:!w-auto sm:max-w-60 sm:!py-2 sm:!pl-3 sm:!pr-2 sm:!text-ink" aria-label={t('pattern')} value={pattern} onChange={(e) => useStore.getState().set({ pattern: e.target.value as Pattern })}>{PATTERNS.map((p) => <option key={p} value={p}>{t(`p_${p}`)}</option>)}</select></span>
            {shared && <button type="button" className="key small !hidden !px-2.5 sm:!inline-flex" aria-label={t('learnTogether')} title={t('learnTogether')} onClick={() => setTogether(true)}><Icon name="friends" size={20} />{mates.length > 0 && <span className="tabular-nums">{mates.length}</span>}</button>}
            <button type="button" className={`key small !px-2.5 ${searching ? 'max-sm:!hidden' : ''}`} aria-label={t('shareMap')} title={t('shareMap')} onClick={() => setSharing(true)}><Icon name="share" size={20} /></button>
            <button type="button" className={`key small !px-2.5 sm:!hidden ${searching ? '!hidden' : ''}`} aria-label={t('search')} onClick={openSearch}><Icon name="search" size={20} /></button>
            <div className={`relative flex-1 sm:block ${searching ? '' : 'hidden'}`}>
              <input ref={search} type="search" className="!w-full !border-0 !bg-raise !py-2 sm:!w-52" onBlur={() => { if (!query) setSearching(false); }} placeholder={t('search')} aria-label={t('search')} value={query} onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) reveal(found[0].id); if (e.key === 'Escape') { setQuery(''); setSearching(false); e.currentTarget.blur(); } }} />
              {query && <ul className="sheet absolute right-0 top-full z-20 mt-2 w-72 overflow-hidden p-1.5 shadow-xl">
                {found.map((n) => <li key={n.id}><button type="button" className="w-full rounded-xl px-3 py-2 text-left hover:bg-high" onClick={() => reveal(n.id)}><strong>{name(n.title)}</strong><span className="block truncate text-sm text-muted">{ancestorsOf(map, n.id).map((a) => name(a.title)).join(' › ')}</span></button></li>)}
                {!found.length && <li className="px-3 py-2 text-muted">{t('noResult')}</li>}</ul>}
            </div>
          </div>
        </div>
        <div className="flex gap-2 no-bar overflow-x-auto pb-1 *:pointer-events-auto *:shrink-0" role="group" aria-label={t('levels')}>
          <button type="button" className="key small" aria-pressed={level === undefined} onClick={() => setLevel(undefined)}>{t('allLevels')} <span className="tabular-nums opacity-75">{numberText(lang, Object.keys(map.nodes).length - 1)}</span></button>
          {map.levels.map((l, i) => <button key={i} type="button" className="key small whitespace-nowrap" aria-pressed={level === i} onClick={() => setLevel(i)}>{name(l)}
            {i > ev.unlocked ? <span role="img" aria-label={t('levelLocked')}><Icon name="lock" size={16} /></span> : <span className="tabular-nums opacity-75">{percent(lang, ev.levels[i]!)}</span>}</button>)}
        </div>
        {level === map.levels.length - 1 && <div className="*:pointer-events-auto"><button type="button" className="key small go" onClick={() => setDeep(true)}><Icon name="branch" size={18} />{t('deepOpen')}</button></div>}
        <div className="*:pointer-events-auto"><MapLanguage map={map} /></div>
        </div>}
        <div className="absolute bottom-4 right-3 flex flex-col gap-2 sm:right-4" style={covered.r ? { right: covered.r + 16 } : undefined}>
          <button type="button" className="key small !px-2.5" aria-label={t('zoomIn')} onClick={() => canvas.current?.zoom(1.6)}><Icon name="plus" /></button>
          <button type="button" className="key small !px-2.5" aria-label={t('zoomOut')} onClick={() => canvas.current?.zoom(1 / 1.6)}><Icon name="minus" /></button>
          <button type="button" className="key small !px-2.5" aria-label={t('fit')} title={`${t('fit')} (F)`} onClick={() => canvas.current?.fit()}><Icon name="fit" /></button>
          <button type="button" className="key small !px-2.5" aria-label={t(alone ? 'fullOff' : 'fullOn')} title={`${t(alone ? 'fullOff' : 'fullOn')} (T)`} onClick={() => setFull(!alone)}><Icon name={alone ? 'small' : 'full'} /></button>
        </div>
        {assist.busy?.task === 'grow' && <p role="status" className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-xl bg-raise px-4 py-2 font-extrabold">{t('growing')}</p>}
        {!panel && !alone && focusId === map.rootId && <p className="pointer-events-none absolute bottom-4 left-44 right-20 hidden text-center text-sm text-muted lg:block"><span data-note className="inline-block rounded-xl bg-bg px-3 py-1">{t('mapHelp')}</span></p>}
        {!panel && assist.problem && <p role="alert" className="sheet absolute bottom-16 left-1/2 -translate-x-1/2 px-4 py-2 text-warn">{t(`ai_${assist.problem}`)}</p>}
      {panel && <aside aria-label={name(map.nodes[selId]!.title)} className="rise sheet absolute inset-x-0 bottom-0 z-20 max-h-[50dvh] overflow-y-auto rounded-b-none shadow-2xl lg:inset-y-0 lg:left-auto lg:max-h-none lg:w-[372px] lg:rounded-none">
        <NodePanel key={selId} map={map} ev={ev} node={map.nodes[selId]!} hue={hueOf(map, focusId, selId)} assist={assist} focusId={focusId} onFocus={focus} onSelect={reveal} onPractice={() => setPractice(map.nodes[selId])} onClose={() => setPanel(false)} />
      </aside>}
      {together && <TogetherDialog map={map} onClose={() => setTogether(false)} />}
      {sharing && <ShareDialog map={map} onClose={() => setSharing(false)} />}
      {deep && <ChatBranches map={map} node={map.nodes[map.rootId]!} assist={assist} onClose={() => setDeep(false)} />}
      {practice && <PracticeDialog map={map} node={practice} onClose={() => setPractice(undefined)} />}
    </div>
  );
}
