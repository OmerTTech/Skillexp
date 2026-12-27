import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildPath, learningOrder, type Section, type Stop } from '../domain/path.ts';
import { ancestorsOf, childrenOf } from '../domain/tree.ts';
import type { SkillMap, SkillNode } from '../domain/types.ts';
import { useT } from '../i18n/index.ts';
import { go, href } from '../lib/route.ts';
import { play } from '../lib/sound.ts';
import { useStore } from '../store/store.ts';
import { Dialog, Icon, Meter } from './bits.tsx';
import { useAssist, useEval, usePanelKeys } from './hooks.ts';
import { MapLanguage } from './MapLanguage.tsx';
import { NodePanel } from './NodePanel.tsx';
import { PracticeDialog } from './Practice.tsx';

const STEP = 126, INNER = 96;
/** The trail swings left and right like a path on a map. */
const swing = (i: number) => Math.round(Math.sin(i * 0.95) * 84);

export function PathView({ map, nodeId }: { map: SkillMap; nodeId?: string | undefined }) {
  const { t, name } = useT();
  const ev = useEval(map);
  const centerId = nodeId && map.nodes[nodeId] ? nodeId : map.rootId;
  const { practice: withPractice, optional } = useStore((s) => s.settings);
  const set = useStore((s) => s.set), progress = useStore((s) => s.progress[map.id]), chests = useStore((s) => s.chests);
  usePanelKeys();
  const [selected, setSelected] = useState<string>(), [practice, setPractice] = useState<SkillNode>(), [chest, setChest] = useState<{ section: Section; stop: Stop }>();
  const [open, setOpen] = useState<string>();
  const assist = useAssist(map);
  /** The direct children of a stop, in learning order. Only this one layer opens in place; the next one needs its own path. */
  const inner = (id: string) => { const all = childrenOf(map, id), some = all.filter((n) => optional || n.tier !== 'optional'); return learningOrder(some.length ? some : all); };
  const deep = (s: Stop) => s.kind === 'learn' && s.nodeId !== centerId && childrenOf(map, s.nodeId).length > 0;
  const focus = (id: string) => { setOpen(undefined); setSelected(undefined); go('path', map.id, id); };
  // Counted here and not by the browser: phones do not report a second tap, and Enter twice should do the same.
  const last = useRef({ id: '', at: 0 }), page = useRef<HTMLDivElement>(null), later = useRef(0);
  const again = (id: string) => { const now = Date.now(), twice = last.current.id === id && now - last.current.at < 450; last.current = { id: twice ? '' : id, at: now }; return twice; };
  // A long path opens where the person stopped, a new one at its beginning. Only when a path opens: finishing a step must not move the page.
  useLayoutEffect(() => {
    const box = page.current, now = box?.querySelector('[data-now]');
    if (!box) return undefined;
    box.scrollTo(0, 0);
    if (now) { const down = now.getBoundingClientRect().top - box.getBoundingClientRect().top; if (down > box.clientHeight * 0.7) box.scrollTo(0, down - box.clientHeight * 0.4); }
    return () => clearTimeout(later.current);
  }, [map.id, centerId]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], [role="dialog"]')) return;
      if (selected) setSelected(undefined); else setOpen(undefined);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [selected]);
  const press = (id: string, more: boolean) => {
    if (more && again(id)) { focus(id); return; }
    if (more) setOpen(open === id ? undefined : id);
    // The panel pushes the path aside, or covers it on a phone, and the second press would miss: a stop with skills opens it by its own link.
    if (!more || (selected && matchMedia('(min-width: 1024px)').matches)) setSelected(id);
  };
  const sections = useMemo(() => buildPath(map, centerId, { practice: withPractice, optional, level: Math.max(ev.unlocked, map.nodes[centerId]!.level) }), [map, centerId, withPractice, optional, ev.unlocked]);
  const isDone = (s: Stop) => s.kind === 'chest' ? !!chests[`${map.id}/${s.id}`] : s.kind === 'practice' ? !!progress?.[s.nodeId]?.practicedAt : ev.nodes.get(s.nodeId)!.crowns > 0;
  const chestReady = (sec: Section) => sec.stops.every((s) => s.kind !== 'learn' || isDone(s));
  const stops = sections.flatMap((s) => s.stops), count = stops.filter(isDone).length;
  const current = sections.flatMap((sec) => sec.stops.filter((s) => !isDone(s) && (s.kind === 'learn' ? ev.nodes.get(s.nodeId)!.status !== 'locked' : s.kind === 'practice' || chestReady(sec))))[0]?.id;
  let index = 0;

  return (
    <div className="flex h-full min-h-0">
      <div ref={page} className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-4 pb-24 pt-5 sm:px-8 sm:pt-8">
          <nav className="mb-1 flex flex-wrap gap-1 font-bold text-muted">{ancestorsOf(map, centerId).map((a) => <span key={a.id}><a className="hover:text-ink hover:underline" href={href('path', map.id, a.id)}>{name(a.title)}</a> ›</span>)}</nav>
          <h1 className="text-3xl">{t('pathTitle', { name: name(map.nodes[centerId]!.title) })}</h1>
          <div className="my-4 flex items-center gap-4"><div className="flex-1"><Meter value={stops.length ? Math.round((count / stops.length) * 100) : 0} label={t('progress')} /></div><span className="font-extrabold">{t('pathOf', { a: count, b: stops.length })}</span></div>
          <div className="mb-8 flex flex-wrap gap-2">
            <button type="button" className="key small" aria-pressed={withPractice} onClick={() => set({ practice: !withPractice })}>{t('withPractice')}</button>
            <button type="button" className="key small" aria-pressed={optional} onClick={() => set({ optional: !optional })}>{t('withOptional')}</button>
            <a className="key small" href={href('map', map.id, centerId === map.rootId ? undefined : centerId)}><Icon name="map" size={18} />{t('openMap')}</a>
          </div>

          <div className="mb-6 empty:hidden"><MapLanguage map={map} /></div>
          {sections.map((sec, si) => {
            const from = index, tops: number[] = [];
            let height = 0;
            for (const s of sec.stops) { tops.push(height); height += STEP + (deep(s) && open === s.nodeId ? inner(s.nodeId).length * INNER + 24 : 0); }
            const trail = sec.stops.map((_, i) => [swing(from + i), tops[i]! + 50] as const);
            return (
              <section key={sec.stops.at(-1)!.id} data-hue={si % 8} className="mb-10">
                <header className="mb-14 rounded-2xl bg-(--hue) px-5 py-3.5 text-(--face-ink) shadow-[0_5px_var(--deep)]"><h2 className="text-xl">{name(map.nodes[sec.nodeId]!.title)}</h2></header>
                <div className="relative mx-auto w-[300px]" style={{ height }}>
                  <svg className="absolute left-1/2 top-0 overflow-visible" width="1" height={height} aria-hidden>
                    <path fill="none" stroke="var(--track)" strokeWidth={14} strokeLinecap="round" strokeDasharray="1 21" d={trail.map(([x, y], i) => (i ? `S${x} ${y - STEP / 2} ${x} ${y}` : `M${x} ${y}`)).join('')} />
                  </svg>
                  {sec.stops.map((s, i) => {
                    index++;
                    const n = map.nodes[s.nodeId]!, e = ev.nodes.get(s.nodeId)!, done = isDone(s), x = swing(from + i);
                    const locked = s.kind === 'learn' ? e.status === 'locked' : s.kind === 'chest' && !chestReady(sec);
                    const text = s.kind === 'learn' ? name(n.title) : s.kind === 'practice' ? t('practiceStop') : t('chest');
                    const right = x <= 0, more = deep(s), opened = more && open === s.nodeId;
                    return (
                      <div key={s.id} data-now={s.id === current || undefined} className="absolute left-1/2" style={{ top: tops[i], transform: `translateX(${x - 39}px)` }}>
                        {s.id === current && <div className="bob absolute -top-9 left-1/2 z-[5] -ml-[39px] w-[78px] text-center"><span className="bubble inline-block">{s.kind === 'learn' && e.pct === 100 ? t('finish') : t('start')}</span></div>}
                        <button type="button" className={`stop ${more ? 'deep' : ''} ${done ? 'done' : locked ? 'locked' : ''}`} {...(more ? { 'aria-expanded': opened, title: t('subPathTip') } : {})} aria-label={`${text}, ${done ? t('st_completed') : locked ? t('st_locked') : t('st_available')}`}
                          onClick={() => s.kind === 'learn' ? press(s.nodeId, more) : s.kind === 'practice' ? setPractice(n) : setChest({ section: sec, stop: s })}>
                          {s.kind === 'learn' && !done && !locked && e.pct > 0 ? <span className="text-lg tabular-nums">{e.pct}%</span> : <Icon size={32} name={s.kind === 'chest' ? 'chest' : s.kind === 'practice' ? 'dumbbell' : done ? 'check' : locked ? 'lock' : 'play'} />}
                        </button>
                        {opened && <ol className="absolute left-[7px] flex flex-col" style={{ top: STEP - 8 }}>{inner(s.nodeId).map((c) => {
                          const ce = ev.nodes.get(c.id)!, cDone = ce.crowns > 0, cLocked = ce.status === 'locked', cMore = childrenOf(map, c.id).length > 0;
                          return <li key={c.id} className="rise relative" style={{ height: INNER }}>
                            <button type="button" className={`stop inner ${cMore ? 'deep' : ''} ${cDone ? 'done' : cLocked ? 'locked' : ''}`} aria-label={`${name(c.title)}, ${cDone ? t('st_completed') : cLocked ? t('st_locked') : t('st_available')}`}
                              onClick={() => { clearTimeout(later.current); if (cMore && again(c.id)) focus(c.id); else if (cMore) later.current = window.setTimeout(setSelected, 460, c.id); else setSelected(c.id); }}>{!cDone && !cLocked && ce.pct > 0 ? <span className="text-sm tabular-nums">{ce.pct}%</span> : <Icon size={24} name={cDone ? 'check' : cLocked ? 'lock' : 'play'} />}</button>
                            <p className={`absolute top-3 w-[118px] text-sm font-extrabold leading-tight sm:w-44 ${right ? 'left-[84px]' : 'right-[84px] text-right'} ${cLocked ? 'text-muted' : ''}`}>{name(c.title)}{cMore && <a className="block text-accent hover:underline" href={href('path', map.id, c.id)}>{t('subPath')}</a>}</p>
                          </li>; })}</ol>}
                        <p className={`absolute top-4 w-[118px] font-extrabold leading-tight sm:w-44 ${right ? 'left-[92px]' : 'right-[92px] text-right'} ${locked ? 'text-muted' : ''}`}>{text}
                          {more && <a className="mt-0.5 block text-sm text-accent hover:underline" href={href('path', map.id, s.nodeId)} title={t('openSubPath')}>{t(opened ? 'openSubPath' : 'subPath')}</a>}
                          {opened && <button type="button" className="mt-0.5 text-sm text-accent hover:underline" onClick={() => setSelected(s.nodeId)}>{t('skillDetails')}</button>}</p>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {selected && map.nodes[selected] && <aside className="rise sheet fixed inset-x-0 bottom-0 z-20 max-h-[70dvh] overflow-y-auto rounded-b-none shadow-2xl lg:static lg:max-h-none lg:w-[372px] lg:shrink-0 lg:rounded-none lg:shadow-none">
        <NodePanel key={selected} map={map} ev={ev} node={map.nodes[selected]!} hue={Math.max(0, sections.findIndex((s) => s.stops.some((x) => x.nodeId === selected))) % 8} assist={assist} onFocus={(id) => go('map', map.id, id)} onSelect={setSelected} onPractice={() => setPractice(map.nodes[selected])} onClose={() => setSelected(undefined)} />
      </aside>}
      {practice && <PracticeDialog map={map} node={practice} onClose={() => setPractice(undefined)} />}
      {chest && <Dialog title={t('chest')} onClose={() => setChest(undefined)}>
        {!chestReady(chest.section) ? <p className="text-lg">{t('chestLocked')}</p> : <>
          <h3 className="mb-3">{t('chestRecap')}</h3>
          <ul className="mb-6 flex flex-col gap-2">{chest.section.stops.filter((s) => s.kind === 'learn').map((s) => <li key={s.id} className="flex items-center gap-3 text-lg"><span className="text-gold"><Icon name="check" /></span>{name(map.nodes[s.nodeId]!.title)}</li>)}</ul>
          {isDone(chest.stop) ? <p className="font-extrabold text-gold">{t('chestOpened')}</p>
            : <button type="button" className="key gold" onClick={() => { play('big'); useStore.getState().openChest(map.id, chest.section.nodeId, chest.stop.id); setChest(undefined); }}><Icon name="chest" />{t('chestOpen')}</button>}</>}
      </Dialog>}
    </div>
  );
}
