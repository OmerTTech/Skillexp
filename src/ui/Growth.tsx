import { timed } from '../domain/week.ts';
import { InterviewKey } from './Interview.tsx';
import { useMemo, useState, type ReactNode } from 'react';
import { badges, levelOf, levelStart, totalXp, xpByDay } from '../domain/game.ts';
import { confidenceOf, remainingHours } from '../domain/progress.ts';
import { childrenOf } from '../domain/tree.ts';
import type { SkillMap, Status } from '../domain/types.ts';
import { dateText, numberText, timeText, percent, useT, type Key } from '../i18n/index.ts';
import { href } from '../lib/route.ts';
import { isCorrection } from '../store/merge.ts';
import { useStore } from '../store/store.ts';
import { Badges } from './Badges.tsx';
import { Icon, Meter, type IconName } from './bits.tsx';
import { Due } from './Due.tsx';
import { useEval } from './hooks.ts';

/** Every chart can be read as a table too. */
function Figure({ title, hint, head, rows, children }: { title: string; hint?: string; head: string[]; rows: (string | number)[][]; children: ReactNode }) {
  const { t } = useT();
  const [table, setTable] = useState(false);
  return (
    <figure className="sheet flex flex-col p-5 sm:p-6">
      <figcaption className="mb-4 flex items-start justify-between gap-3"><span><h2 className="text-xl">{title}</h2>{hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}</span>
        <button type="button" className="key quiet shrink-0 text-sm" onClick={() => setTable(!table)}>{table ? t('asChart') : t('asTable')}</button></figcaption>
      {table ? <table className="w-full text-left"><thead><tr>{head.map((h) => <th key={h} className="border-b-2 border-line py-1.5 pr-3">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-line py-1.5 pr-3 tabular-nums">{c}</td>)}</tr>)}</tbody></table> : children}
    </figure>
  );
}

const wedge = (r0: number, r1: number, a0: number, a1: number) => {
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`, big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r0, a0)}L${p(r1, a0)}A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)}Z`;
};
function Wheel({ items, center }: { items: { id: string; name: string; pct: number; hue: number; url: string }[]; center: number }) {
  const { lang } = useT();
  const [hot, setHot] = useState<string>();
  const n = items.length, R0 = 36, R1 = 132, gap = n > 1 ? 0.035 : 0;
  const h = items.find((i) => i.id === hot);
  // Too many names run into each other: then the slices carry numbers and the names stand below.
  const many = n > 8;
  return (<>
    <svg viewBox="-235 -172 470 344" className="w-full" role="group">
      {[25, 50, 75, 100].map((v) => <circle key={v} r={R0 + ((R1 - R0) * v) / 100} fill="none" stroke="var(--line)" strokeWidth={1} />)}
      {items.map((it, i) => {
        const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 + gap / 2, a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2 - gap / 2 - (n === 1 ? 0.001 : 0), m = (a0 + a1) / 2;
        const lx = (R1 + 12) * Math.cos(m), ly = (R1 + 12) * Math.sin(m), anchor = Math.abs(Math.cos(m)) < 0.25 ? 'middle' : lx > 0 ? 'start' : 'end';
        return <a key={it.id} href={it.url} data-hue={it.hue} aria-label={`${it.name} ${it.pct}%`} onPointerEnter={() => setHot(it.id)} onPointerLeave={() => setHot(undefined)} onFocus={() => setHot(it.id)} onBlur={() => setHot(undefined)}>
          <path d={wedge(R0, R1, a0, a1)} fill={hot === it.id ? 'var(--high)' : 'transparent'} />
          {it.pct > 0 && <path d={wedge(R0, R0 + ((R1 - R0) * it.pct) / 100, a0, a1)} fill="var(--hue)" />}
          <text x={lx} y={ly + 4 + (anchor === 'middle' ? (ly > 0 ? 8 : -4) : 0)} textAnchor={anchor} fontSize={12.5} fontWeight={800} fill="var(--ink)">{many ? i + 1 : it.name.length > 14 ? `${it.name.slice(0, 12).trimEnd()}…` : it.name}</text></a>;
      })}
      <text textAnchor="middle" y={7} fontSize={19} fontWeight={900} fill="var(--ink)">{percent(lang, h?.pct ?? center)}</text>
    </svg>
    {many && <ol className="mt-4 grid gap-x-5 gap-y-1 sm:grid-cols-2">{items.map((it, i) => <li key={it.id} data-hue={it.hue}>
      <a href={it.url} className={`flex items-baseline gap-2 rounded-lg px-2 py-1 text-sm font-bold ${hot === it.id ? 'bg-high' : 'hover:bg-high'}`} onPointerEnter={() => setHot(it.id)} onPointerLeave={() => setHot(undefined)}>
        <span className="w-5 shrink-0 text-right tabular-nums text-(--hue)">{i + 1}</span><span className="min-w-0 flex-1">{it.name}</span><span className="tabular-nums text-muted">{percent(lang, it.pct)}</span></a></li>)}</ol>}
  </>);
}

const STATUS: { s: Status; color: string; icon: IconName }[] = [
  { s: 'completed', color: 'var(--gold)', icon: 'check' }, { s: 'review', color: 'var(--b1)', icon: 'again' }, { s: 'practiced', color: 'var(--b7)', icon: 'dumbbell' }, { s: 'learning', color: 'var(--b0)', icon: 'play' }, { s: 'available', color: 'var(--muted)', icon: 'today' }, { s: 'locked', color: 'var(--lock)', icon: 'lock' },
];

const SHOWN = new Set(['complete', 'reopen', 'practice', 'review', 'evidence', 'chest']);

export function Growth({ map: first }: { map: SkillMap }) {
  const { t, name, lang } = useT();
  const { maps, progress, events, chests } = useStore();
  const [id, setId] = useState(first.id);
  const map = maps[id] ?? first;
  const ev = useEval(map);
  const xp = totalXp(events), lv = levelOf(xp);
  const days = useMemo(() => xpByDay(events, 14), [events]);
  const top = Math.max(1, ...days.map((d) => d.xp));
  const [hot, setHot] = useState<number>();
  const kids = childrenOf(map, map.rootId);
  const wheel = kids.slice(0, 16).map((k, i) => ({ id: k.id, name: name(k.title), pct: ev.nodes.get(k.id)!.pct, hue: i % 8, url: href('map', map.id, k.id) }));
  const mine = progress[map.id] ?? {};
  const done = Object.entries(mine).filter(([n, p]) => p.completedAt && map.nodes[n]).map(([, p]) => p);
  const proven = done.length ? Math.round(done.reduce((s, p) => s + confidenceOf(p), 0) / done.length) : 0;
  const pct = ev.nodes.get(map.rootId)!.pct;
  const mix = STATUS.map((x) => ({ ...x, n: [...ev.nodes].filter(([n, e]) => n !== map.rootId && e.status === x.s).length }));
  const real = timed(map, progress[map.id] ?? {});
  const total = mix.reduce((s, x) => s + x.n, 0);
  const left = remainingHours(map, ev), hours = map.weeklyHours ?? 5;
  const list = badges(Object.values(maps), progress, events, Object.keys(chests).length);
  const recent = useMemo(() => events.filter((e) => SHOWN.has(e.kind) && !isCorrection(e) && maps[e.mapId]?.nodes[e.nodeId]).slice(-10).reverse(), [events, maps]);
  const date = (d: Date) => dateText(lang, d);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
      <h1 className="text-4xl sm:text-5xl">{t('growth')}</h1>
      <section className="mb-9 mt-6 flex items-center gap-x-5 sm:gap-x-8">
        <div className="grid size-20 shrink-0 place-items-center rounded-full bg-gold sm:size-28 text-[#2f2203] shadow-[0_9px_var(--gold-deep)]"><span className="text-4xl font-black tabular-nums sm:text-5xl">{lv.level}</span></div>
        <div className="min-w-0 flex-1"><p className="text-2xl font-extrabold">{t('level', { n: lv.level })}</p><div className="my-2"><Meter value={Math.round((lv.into / lv.span) * 100)} label={t('level', { n: lv.level })} fill="var(--gold)" /></div>
          <p className="text-muted">{t('xpTotal', { n: numberText(lang, xp) })}. {t('toNext', { n: lv.level + 1, x: levelStart(lv.level + 1) - xp })}</p></div>
      </section>
      {Object.keys(maps).length > 1 && <label className="mb-5 flex max-w-sm items-center gap-3 font-extrabold"><span className="shrink-0">{t('whichMap')}</span><select value={map.id} onChange={(e) => setId(e.target.value)}>{Object.values(maps).map((m) => <option key={m.id} value={m.id}>{name(m.title)}</option>)}</select></label>}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <Figure title={t('wheel')} hint={t('wheelHint')} head={[t('branch'), t('progress')]} rows={wheel.map((w) => [w.name, percent(lang, w.pct)])}>
          {wheel.length ? <Wheel items={wheel} center={pct} /> : <p className="text-muted">{t('noSkills')}</p>}</Figure>
        <Figure title={t('xpDays')} head={[t('day'), 'XP', t('skillsDone')]} rows={days.map((d) => [date(d.day), d.xp, d.done])}>
          {xp > 0 ? <div className="mt-auto"><p className="mb-2 h-6 font-extrabold" aria-live="polite">{hot !== undefined && `${date(days[hot]!.day)}: ${t('xpTotal', { n: days[hot]!.xp })}`}</p>
            <div className="flex h-52 items-end gap-[2px] border-b-2 border-line sm:gap-1.5" onPointerLeave={() => setHot(undefined)}>{days.map((d, i) => <button key={i} type="button" className="flex h-full flex-1 cursor-default items-end justify-center" aria-label={`${date(d.day)}: ${d.xp} XP`} onPointerEnter={() => setHot(i)} onFocus={() => setHot(i)}>
              <i className="block w-full max-w-6 rounded-t" style={{ height: `${(d.xp / top) * 100}%`, background: 'var(--go)', opacity: hot === undefined || hot === i ? 1 : 0.5 }} /></button>)}</div>
            <div className="mt-1.5 flex justify-between text-sm text-muted"><span>{date(days[0]!.day)}</span><span>{date(days.at(-1)!.day)}</span></div></div> : <p className="text-muted">{t('nothingYet')}</p>}</Figure>
        <Figure title={t('levelProgress')} head={[t('levels'), t('progress')]} rows={map.levels.map((l, i) => [name(l), percent(lang, ev.levels[i]!)])}>
          <ol className="flex flex-col gap-4">{map.levels.map((l, i) => <li key={i}><div className="mb-1.5 flex justify-between font-extrabold"><span className="flex items-center gap-2">{name(l)}{i > ev.unlocked && <Icon name="lock" size={16} />}</span><span className="tabular-nums">{percent(lang, ev.levels[i]!)}</span></div><Meter value={ev.levels[i]!} label={name(l)} /></li>)}</ol></Figure>
        <Figure title={t('statusMix')} head={[t('statusMix'), t('skillsCount', { n: total })]} rows={mix.map((x) => [t(`st_${x.s}`), x.n])}>
          <div className="mb-5 flex h-9 gap-[2px] overflow-hidden rounded-lg">{mix.filter((x) => x.n).map((x) => <i key={x.s} title={`${t(`st_${x.s}`)}: ${x.n}`} style={{ flex: x.n, minWidth: 4, background: x.color }} />)}</div>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5">{mix.map((x) => <li key={x.s} className="flex items-center gap-2.5"><i className="size-3.5 shrink-0 rounded" style={{ background: x.color }} /><span className="flex-1">{t(`st_${x.s}`)}</span><strong className="tabular-nums">{x.n}</strong></li>)}</ul></Figure>

        <section className="sheet p-5 sm:p-6"><h2 className="mb-4 text-xl">{t('plan')}</h2>
          {left[1] > 0 ? <><p className="text-lg">{t('planLeft', { a: left[0], b: left[1] })}</p>
            <label className="my-4 flex items-center gap-4"><span className="shrink-0 font-extrabold">{t('weekly')}</span><input type="range" min={1} max={40} value={hours} onChange={(e) => useStore.getState().patchMap(map.id, { weeklyHours: Number(e.target.value) })} className="!w-full flex-1" /><strong className="w-8 text-right tabular-nums">{hours}</strong></label>
            <p className="text-lg font-extrabold">{t('planWeeks', { h: hours, a: Math.max(1, Math.round(left[0] / hours)), b: Math.max(1, Math.ceil(left[1] / hours)) })}</p><label className="mb-3 mt-5 flex flex-wrap items-center gap-x-4 gap-y-2"><span className="font-extrabold">{t('due')}</span><input type="date" className="!w-auto" value={map.due ?? ''} onChange={(e) => useStore.getState().patchMap(map.id, { due: e.target.value || undefined })} /></label><Due due={map.due} left={left} />
            <p className="mt-3 text-sm text-muted">{t('planNote')}</p></> : <p>{t('planDone')}</p>}</section>
        <section className="sheet p-5 sm:p-6"><h2 className="mb-4 text-xl">{t('learnedVs')}</h2>
          <div className="mb-1.5 flex justify-between font-extrabold"><span>{t('learnedShare')}</span><span>{percent(lang, pct)}</span></div><Meter value={pct} label={t('learnedShare')} />
          <div className="mb-1.5 mt-5 flex justify-between font-extrabold"><span>{t('provenShare')}</span><span>{percent(lang, proven)}</span></div><Meter value={proven} label={t('provenShare')} fill="var(--gold)" />
          <p className="mt-4 text-sm text-muted">{t('provenHint')}</p></section>
        <section className="sheet p-5 sm:p-6"><h2 className="mb-3 text-xl">{t('timedTitle')}</h2>
          <p>{real.n ? t('timedText', { n: real.n, a: real.hours[0], b: real.hours[1], t: timeText(t, real.minutes) }) : t('timedNone')}</p></section>
        <section className="sheet p-5 sm:p-6"><h2 className="mb-3 text-xl">{t('interview')}</h2><p className="mb-4">{t('interviewHint')}</p><InterviewKey key={map.id} map={map} /></section>
      </div>

      <Badges list={list} />

      <h2 className="mb-4 mt-12 text-2xl">{t('recent')}</h2>
      {recent.length ? <ul className="divide-y divide-line">{recent.map((e) => <li key={e.id} className="flex items-baseline gap-4 py-2.5"><time className="w-16 shrink-0 text-sm text-muted" dateTime={new Date(e.at).toISOString()}>{date(new Date(e.at))}</time>
        <a className="min-w-0 flex-1 truncate font-extrabold hover:underline" href={href('map', e.mapId, e.nodeId)}>{name(maps[e.mapId]!.nodes[e.nodeId]!.title)}</a><span className="shrink-0 text-sm text-muted">{t((e.xp < 0 || (e.undoes && !e.xp)) && e.kind !== 'reopen' ? 'ev_undone' : `ev_${e.kind}` as Key)}</span><strong className="w-10 shrink-0 text-right tabular-nums">{e.xp ? (e.xp > 0 ? `+${e.xp}` : e.xp) : ''}</strong></li>)}</ul> : <p className="text-muted">{t('recentNone')}</p>}

    </div>
  );
}
