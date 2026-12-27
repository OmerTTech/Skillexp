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
import { markOf, Pal, useMates } from './Together.tsx';

const STEP = 126, INNER = 96, SHIFT = 15;
/** An opened skill below a stop. `depth` 1 is a direct child of the stop. */
interface Row { n: SkillNode; depth: number; more: boolean; opened: boolean; top: number; height: number }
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
  const [open, setOpen] = useState<readonly string[]>([]);
  const assist = useAssist(map);
  /** What is open below a stop, as one column in learning order. Only skills that were pressed are walked and drawn, however large the map is. */
  const below = (id: string, depth = 1, out: Row[] = []): Row[] => {
    const all = childrenOf(map, id), some = all.filter((n) => optional || n.tier !== 'optional');
    for (const n of learningOrder(some.length ? some : all)) {
      const more = childrenOf(map, n.id).length > 0, opened = more && open.includes(n.id), before = out.at(-1);
      out.push({ n, depth, more, opened, top: before ? before.top + before.height : 0, height: INNER + (opened ? 20 : 0) });
      if (opened) below(n.id, depth + 1, out);
    }
    return out;
  };
  const heightOf = (rows: Row[]) => { const end = rows.at(-1); return end ? end.top + end.height + 24 : 0; };
  /** Closing a skill closes what is open inside it. Its neighbours stay open: if they closed, the pressed button would jump away. */
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id && !ancestorsOf(map, x).some((a) => a.id === id)) : [...o, id]));
  const deep = (s: Stop) => s.kind === 'learn' && s.nodeId !== centerId && childrenOf(map, s.nodeId).length > 0;
  const focus = (id: string) => { setOpen([]); setSelected(undefined); go('path', map.id, id); };
  // Counted here and not by the browser: phones do not report a second tap, and Enter twice should do the same.
  const last = useRef({ id: '', at: 0 }), page = useRef<HTMLDivElement>(null);
  const again = (id: string) => { const now = Date.now(), twice = last.current.id === id && now - last.current.at < 450; last.current = { id: twice ? '' : id, at: now }; return twice; };
  // A long path opens where the person stopped, a new one at its beginning. Only when a path opens: finishing a step must not move the page.
  useLayoutEffect(() => {
    const box = page.current, now = box?.querySelector('[data-now]');
    if (!box) return;
    box.scrollTo(0, 0);
    if (now) { const down = now.getBoundingClientRect().top - box.getBoundingClientRect().top; if (down > box.clientHeight * 0.7) box.scrollTo(0, down - box.clientHeight * 0.4); }
  }, [map.id, centerId]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open], [role="dialog"]')) return;
      if (selected) setSelected(undefined); else setOpen((o) => o.slice(0, -1));
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [selected]);
  const press = (id: string, more: boolean) => {
    if (more && again(id)) { focus(id); return; }
    if (more) toggle(id);
    // The panel pushes the path aside, or covers it on a phone, and the second press would miss: a stop with skills opens it by its own link.
    if (!more || (selected && matchMedia('(min-width: 1024px)').matches)) setSelected(id);
  };
  const sections = useMemo(() => buildPath(map, centerId, { practice: withPractice, optional, level: Math.max(ev.unlocked, map.nodes[centerId]!.level) }), [map, centerId, withPractice, optional, ev.unlocked]);
  const mates = useMates(map, true), marks = useStore((x) => x.settings.marks);
  const also = (id: string) => { const who = marks ? mates.filter((m) => m.finished.has(id)) : []; return who.length ? `, ${t('alsoDone', { name: who.map((m) => m.name).join(', ') })}` : ''; };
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
            for (const s of sec.stops) { tops.push(height); height += STEP + (deep(s) && open.includes(s.nodeId) ? heightOf(below(s.nodeId)) : 0); }
            // Beside opened skills the road goes straight down, or its dots would run behind their names.
            const trail = sec.stops.flatMap((_, i) => { const x = swing(from + i), y = tops[i]! + 50, more = (tops[i + 1] ?? height) - tops[i]! - STEP; return more ? [[x, y], [x, y + more]] as const : [[x, y]] as const; });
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
                    const right = x <= 0, more = deep(s), opened = more && open.includes(s.nodeId);
                    return (
                      <div key={s.id} data-now={s.id === current || undefined} className="absolute left-1/2" style={{ top: tops[i], transform: `translateX(${x - 39}px)` }}>
                        {s.id === current && <div className="bob absolute -top-9 left-1/2 z-[5] -ml-[39px] w-[78px] text-center"><span className="bubble inline-block">{s.kind === 'learn' && e.pct === 100 ? t('finish') : t('start')}</span></div>}
                        <button type="button" className={`stop ${more ? 'deep' : ''} ${done ? 'done' : locked ? 'locked' : ''}`} {...(more ? { 'aria-expanded': opened, title: t('subPathTip') } : {})} aria-label={`${text}, ${done ? t('st_completed') : locked ? t('st_locked') : t('st_available')}${s.kind === 'learn' ? also(s.nodeId) : ''}`}
                          onClick={() => s.kind === 'learn' ? press(s.nodeId, more) : s.kind === 'practice' ? setPractice(n) : setChest({ section: sec, stop: s })}>
                          {s.kind === 'learn' && !done && !locked && e.pct > 0 ? <span className="text-lg tabular-nums">{e.pct}%</span> : <Icon size={32} name={s.kind === 'chest' ? 'chest' : s.kind === 'practice' ? 'dumbbell' : done ? 'check' : locked ? 'lock' : 'play'} />}
                          {marks && s.kind === 'learn' && <Pal mark={markOf(mates, s.nodeId)} />}
                        </button>
                        {opened && <ol className="absolute left-[7px]" style={{ top: STEP - 8 }}>{below(s.nodeId).map((c) => {
                          // Each layer stands a little further out and is a little smaller; the names stay in one line.
                          const id = c.n.id, ce = ev.nodes.get(id)!, cDone = ce.crowns > 0, cLocked = ce.status === 'locked', out = Math.min(c.depth - 1, 4), size = 1 - Math.min(c.depth - 1, 3) * 0.13;
                          return <li key={id} aria-level={c.depth} className="rise absolute left-0" style={{ top: c.top, height: c.height }}>
                            <button type="button" className={`stop inner ${c.more ? 'deep' : ''} ${cDone ? 'done' : cLocked ? 'locked' : ''}`} style={{ translate: `${(right ? -1 : 1) * out * SHIFT}px 0`, scale: String(size) }} {...(c.more ? { 'aria-expanded': c.opened, title: t('subPathTip') } : {})}
                              aria-label={`${name(c.n.title)}, ${cDone ? t('st_completed') : cLocked ? t('st_locked') : t('st_available')}${also(id)}`} onClick={() => press(id, c.more)}>{!cDone && !cLocked && ce.pct > 0 ? <span className="text-sm tabular-nums">{ce.pct}%</span> : <Icon size={24} name={cDone ? 'check' : cLocked ? 'lock' : 'play'} />}{marks && <Pal mark={markOf(mates, id)} />}</button>
                            <p className={`absolute top-3 w-[118px] text-sm font-extrabold leading-tight sm:w-44 ${right ? 'left-[84px]' : 'right-[84px] text-right'} ${cLocked ? 'text-muted' : ''}`}>{name(c.n.title)}
                              {c.more && <a className="block text-accent hover:underline" href={href('path', map.id, id)} title={t('openSubPath')}>{t(c.opened ? 'openSubPath' : 'subPath')}</a>}
                              {c.opened && <button type="button" className="text-accent hover:underline" onClick={() => setSelected(id)}>{t('skillDetails')}</button>}</p>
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
        <NodePanel key={selected} map={map} ev={ev} node={map.nodes[selected]!} hue={Math.max(0, sections.findIndex((s) => s.stops.some((x) => x.nodeId === selected || ancestorsOf(map, selected).some((a) => a.id === x.nodeId)))) % 8} assist={assist} onFocus={(id) => go('map', map.id, id)} onSelect={setSelected} onPractice={() => setPractice(map.nodes[selected])} onClose={() => setSelected(undefined)} />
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
