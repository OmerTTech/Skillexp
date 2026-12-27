import type { Mate } from '../sync/together.ts';
import { markOf, markParts } from './Together.tsx';
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { bounds, decor, layout, RADIUS, type Layout, type LNode, type Pattern, type Placed } from '../domain/layout.ts';
import type { MapEval } from '../domain/progress.ts';
import { childrenOf, tx } from '../domain/tree.ts';
import type { Lang, SkillMap, Status } from '../domain/types.ts';
import { motionOff } from '../lib/motion.ts';
import { useStore } from '../store/store.ts';

export interface CanvasHandle { zoom(f: number): void; fit(): void; show(id: string): void }
interface Props {
  map: SkillMap; ev: MapEval; focusId: string; selectedId: string; pattern: Pattern; maxLevel: number; lang: Lang;
  hintId?: string | undefined; hintText: string; growing: boolean; label: string;
  /** Part of the canvas covered by the skill panel: pixels from the right and from the bottom. */
  /** Friends who learn this map too, and what a mark says aloud. */ mates: Mate[]; also(names: string): string;
  covered: { r: number; b: number }; /** Full screen: nothing but the map, so it may use the room of the rows above it. */ alone: boolean; statusName: (s: Status) => string;
  onSelect(id: string): void; onFocus(id: string): void; onUp(): void; ref: Ref<CanvasHandle>;
}
interface View { k: number; x: number; y: number }
type Side = 'd' | 'u' | 'l' | 'r';
interface Name { lines: string[]; fs: number; side: Side; dx?: number }
interface Spot { side: Side; gap: number }
interface Shown { id: string; z: number; hidden: number; name?: Name | undefined; /** Where the "next" bubble has the most room. */ spot?: Spot | undefined }
type Pos = Pick<Placed, 'x' | 'y' | 's' | 'sx' | 'sy' | 'cx' | 'cy'>;
const KEYS = ['x', 'y', 's', 'sx', 'sy', 'cx', 'cy'] as const;

/** Splits a long name over two lines at the most even point. */
function wrap(text: string, max: number): string[] {
  if (text.length <= max || !text.includes(' ')) return [text.length > 26 ? `${text.slice(0, 25)}…` : text];
  const words = text.split(' ');
  let best = [text], cost = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    if (Math.max(a.length, b.length) < cost) { cost = Math.max(a.length, b.length); best = [a, b]; }
  }
  return best.map((l) => (l.length > 26 ? `${l.slice(0, 25)}…` : l));
}

/** Whether the second ring would be too small to be drawn at this scale. */
const ringHidden = (l: Layout, k: number) => { const ring = [...l.values()].filter((q) => q.depth === 2); return ring.length > 0 && !ring.some((q) => q.s * k > 0.2); };

export function MapCanvas(p: Props) {
  const { map, ev, focusId, pattern, maxLevel, lang } = p;
  const svg = useRef<SVGSVGElement>(null), world = useRef<SVGGElement>(null), fx = useRef<SVGGElement>(null), mini = useRef<SVGRectElement>(null);
  const nodes = useRef(new Map<string, SVGGElement>()), edges = useRef(new Map<string, SVGPathElement>());
  const view = useRef<View>({ k: 1, x: 0, y: 0 }), pos = useRef(new Map<string, Pos>()), size = useRef({ w: 0, h: 0 });
  const cover = useRef(p.covered), resting = useRef<View | undefined>(undefined);
  cover.current = p.covered;
  const alone = useRef(p.alone);
  alone.current = p.alone;
  const anim = useRef(0), fitK = useRef(1), fold = useRef(0), refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [shown, setShown] = useState<Shown[]>([]);

  const root = useMemo(() => {
    const build = (id: string): LNode => ({
      id, optional: map.nodes[id]!.tier === 'optional',
      kids: childrenOf(map, id).filter((c) => c.level <= maxLevel).map((c) => build(c.id)),
    });
    return build(focusId);
  }, [map, focusId, maxLevel]);
  const lay = useMemo(() => layout(root, pattern), [root, pattern]);
  const deco = useMemo(() => decor(root, pattern), [root, pattern]);
  const box = useMemo(() => bounds(lay), [lay]);
  const current = useRef({ lay, root, map, lang, pattern, hint: '', hintText: '' });
  current.current = { lay, root, map, lang, pattern, hint: p.hintId ?? '', hintText: p.hintText };

  const place = useCallback(() => {
    for (const [id, el] of nodes.current) {
      const q = pos.current.get(id);
      if (q) el.setAttribute('transform', `translate(${q.x} ${q.y}) scale(${q.s})`);
    }
    for (const [id, el] of edges.current) {
      const q = pos.current.get(id);
      if (!q) continue;
      el.setAttribute('d', `M${q.sx} ${q.sy}Q${q.cx} ${q.cy} ${q.x} ${q.y}`);
      el.setAttribute('stroke-width', String(Math.max(0.0001, 6.5 * q.s)));
    }
  }, []);
  const camera = useCallback(() => {
    const { k, x, y } = view.current;
    world.current?.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
    const m = mini.current;
    if (m) { m.setAttribute('x', String(-x / k)); m.setAttribute('y', String(-y / k)); m.setAttribute('width', String(size.current.w / k)); m.setAttribute('height', String(size.current.h / k)); }
  }, []);

  /** Decides which branches are close enough to read, then gives names to the ones that have room. */
  const refresh = useCallback(() => {
    clearTimeout(refreshTimer.current); refreshTimer.current = undefined;
    const { lay: l, root: r, map: m, lang: lg, pattern: pt } = current.current;
    const { k, x, y } = view.current, { w, h } = size.current;
    if (!w) return;
    const small = (q: Placed) => q.depth === 1 && k <= fold.current;
    const on = (q: Placed, pad: number) => { const sx = q.x * k + x, sy = q.y * k + y; return sx > -pad && sx < w + pad && sy > -pad && sy < h + pad; };
    const list: { n: LNode; q: Placed; hidden: number }[] = [];
    const visit = (n: LNode) => {
      const q = l.get(n.id)!;
      const first = n.kids[0] && l.get(n.kids[0].id)!;
      const open = !!first && !small(q) && first.s * k > (q.depth === 0 ? 0.1 : q.depth === 1 ? 0.2 : 0.37) && (q.depth < 2 || on(q, 160 * q.s * k + 60));
      list.push({ n, q, hidden: first && !open ? n.kids.length : 0 });
      if (open) for (const c of n.kids) if (l.get(c.id)!.depth < 3 || on(l.get(c.id)!, 140)) visit(c);
    };
    visit(r);
    const boxes: [number, number, number, number][] = list.map(({ q }) => { const c = (q.depth ? 45 : 53) * q.s * k, sx = q.x * k + x, sy = q.y * k + y; return [sx - c, sy - c, sx + c, sy + c]; });
    // Names keep clear of the line of help at the bottom.
    const note = svg.current?.parentElement?.querySelector('[data-note]')?.getBoundingClientRect(), own = svg.current?.getBoundingClientRect();
    if (note?.width && own) boxes.push([note.left - own.left, note.top - own.top, note.right - own.left, note.bottom - own.top]);
    const hinted = l.get(current.current.hint);
    let spot: Spot | undefined;
    /** The "next" bubble goes where it hides least, if need be beyond the name of its own skill. */
    const placeBubble = () => {
      if (!hinted) return;
      const named = pt === 'hive' ? undefined : names.get(current.current.hint);
      const sx = hinted.x * k + x, sy = hinted.y * k + y, z = hinted.s * k, c = 45 * z, half = Math.max(30, current.current.hintText.length * 4.5 + 10);
      const wide = named ? Math.max(...named.lines.map((t) => t.length)) * named.fs * z * 0.57 + 4 : 0, tall = named ? named.lines.length * named.fs * z * 1.12 + 2 : 0;
      const gap = (side: Side) => (named?.side !== side ? 0 : side === 'l' || side === 'r' ? wide : tall);
      const at = (side: Side): [number, number, number, number] => {
        const g = c + gap(side);
        return side === 'u' ? [sx - half, sy - g - 34, sx + half, sy - g] : side === 'd' ? [sx - half, sy + g, sx + half, sy + g + 34] : side === 'l' ? [sx - g - 10 - half * 2, sy - 14, sx - g, sy + 14] : [sx + g, sy - 14, sx + g + 10 + half * 2, sy + 14];
      };
      const covered = (b: number[]) => boxes.reduce((sum, o) => sum + Math.max(0, Math.min(b[2]!, o[2]) - Math.max(b[0]!, o[0])) * Math.max(0, Math.min(b[3]!, o[3]) - Math.max(b[1]!, o[1])), 0);
      // Above is the usual place; another side has to be clearly better.
      let side: Side = 'u', least = covered(at('u')) - 60;
      for (const o of ['l', 'r', 'd'] as const) { const n = covered(at(o)); if (n < least) { least = n; side = o; } }
      boxes.push(at(side));
      spot = { side, gap: Math.round(gap(side) / z) };
    };
    const free = (b: readonly number[]) => boxes.every((o) => b[0]! >= o[2] || b[2]! <= o[0] || b[1]! >= o[3] || b[3]! <= o[1]);
    const names = new Map<string, Name>();
    for (const { n, q } of [...list].sort((a, b) => Number(b.n.id === current.current.hint) - Number(a.n.id === current.current.hint) || a.q.depth - b.q.depth || b.q.s - a.q.s)) {
      if (!spot && n.id !== current.current.hint) placeBubble();
      const z = q.s * k, title = tx(m.nodes[n.id]!.title, lg);
      if (z < 0.22) continue;
      const px = q.depth === 0 ? 18 : q.depth === 1 ? Math.min(16, Math.max(12.5, 17 * z)) : Math.min(15, Math.max(11.5, 19 * z));
      if (pt === 'hive' && q.depth <= 2) {
        const lines = wrap(title, 11), longest = Math.max(...lines.map((s) => s.length));
        names.set(n.id, { lines, fs: Math.min(13.5, 96 / (longest * 0.58)) / q.s, side: 'd' });
        continue;
      }
      const lines = wrap(title, 15), bw = Math.max(...lines.map((s) => s.length)) * px * 0.57, bh = lines.length * px * 1.12;
      const sx = q.x * k + x, sy = q.y * k + y, c = 45 * z + 4;
      const at: Record<Side, number[]> = {
        d: [sx - bw / 2, sy + c, sx + bw / 2, sy + c + bh], u: [sx - bw / 2, sy - c - bh, sx + bw / 2, sy - c],
        r: [sx + c, sy - bh / 2, sx + c + bw, sy + bh / 2], l: [sx - c - bw, sy - bh / 2, sx - c, sy + bh / 2],
      };
      const cos = Math.cos(q.dir), out: Side = cos > 0.45 ? 'r' : cos < -0.45 ? 'l' : Math.sin(q.dir) < 0 ? 'u' : 'd';
      const order: Side[] = pt === 'tree' && q.depth < 2 ? ['u', 'r', 'd', 'l'] : q.depth < 2 ? ['d', 'u', 'r', 'l'] : [out, 'd', 'u', 'r', 'l'];
      let side = order.find((s) => free(at[s])), dx = 0;
      // A name that only just touches a neighbour moves aside a little instead of disappearing.
      if (!side) for (const s of ['u', 'd'] as const) for (const f of [0.2, -0.2, 0.36, -0.36]) {
        if (!side && free([at[s][0]! + f * bw, at[s][1]!, at[s][2]! + f * bw, at[s][3]!])) { side = s; dx = f * bw; }
      }
      side ??= q.depth === 0 ? 'd' : undefined;
      if (!side) continue;
      const b = at[side];
      boxes.push([b[0]! + dx, b[1]!, b[2]! + dx, b[3]!]);
      names.set(n.id, { lines, fs: px / z, side, dx: dx / z });
    }
    setShown(list.map(({ n, q, hidden }) => ({ id: n.id, z: q.s * k, hidden, name: names.get(n.id), spot: n.id === current.current.hint ? spot : undefined })));
  }, []);
  const refreshSoon = useCallback(() => { refreshTimer.current ??= setTimeout(refresh, 70); }, [refresh]);

  const fitted = useCallback((l: Layout): View => {
    // A phone cannot show two rings legibly: it frames the main branches, and the rest is one drag away.
    const phone = size.current.w < 640, w = size.current.w - cover.current.r, h = size.current.h;
    const px = phone ? 52 : current.current.pattern === 'tree' ? 130 : 124, top = alone.current ? 70 : phone ? 124 : 168, bottom = alone.current ? 70 : phone ? 80 : 104, pad = current.current.pattern === 'hive' ? 40 : 0;
    // A skill with two or three branches does not have to fill the screen: bubbles keep about the size they had before.
    const scale = (b: ReturnType<typeof bounds>) => Math.min(phone ? 0.8 : 0.85, Math.max(0.05, Math.min((w - px * 2) / (b.x1 - b.x0 + pad * 2 || 1), (h - top - bottom) / (b.y1 - b.y0 + pad * 2 || 1))));
    let b = bounds(l, phone ? 1 : 2), k = scale(b);
    fold.current = 0;
    // Two rings do not fit: rather the main branches at a good size, closed until somebody zooms in, than dots in an empty page.
    if (!phone && ringHidden(l, k)) { b = bounds(l, 1); k = scale(b); fold.current = k * 1.2; }
    fitK.current = k;
    if (phone && k < 0.4) {
      const o = [...l.values()].find((q) => q.depth === 0)!, z = 0.4;
      const tall = (b.y1 - b.y0) * z > h - top - bottom, wideMap = (b.x1 - b.x0) * z > w;
      return (resting.current = { k: z, x: wideMap && o.x < b.x0 + 1 ? 60 - o.x * z : w / 2 - o.x * z, y: tall && o.y < b.y0 + 1 ? top + 40 - o.y * z : (top + h - bottom) / 2 - o.y * z });
    }
    const place = (k: number, w: number): View => ({ k, x: w / 2 - ((b.x0 + b.x1) / 2) * k, y: top + (h - top - bottom) / 2 - ((b.y0 + b.y1) / 2) * k });
    // The column of buttons in the lower right corner of a phone may not cover a skill: if it would, the map makes room for it.
    const tools = 44, under = (v: View) => [...l.values()].some((q) => q.depth <= 1 && q.x * v.k + v.x + 46 * q.s * v.k > w - tools - 14 && q.y * v.k + v.y + 46 * q.s * v.k > h - 200);
    let to = place(k, w);
    if (phone && under(to)) { k = fitK.current = Math.min(k, Math.max(0.4, (w - tools - px * 2) / (b.x1 - b.x0 + pad * 2 || 1))); to = place(k, w - tools); }
    return (resting.current = to);
  }, []);

  const glide = useCallback((to: View, ms = 480) => {
    cancelAnimationFrame(anim.current);
    const from = { ...view.current };
    const end = () => { view.current = to; camera(); refresh(); };
    if (motionOff() || document.hidden) return end();
    const t0 = performance.now(), { w, h } = size.current;
    // Keep the world point that ends in the middle on a straight line; interpolating x and y alone would swerve.
    const mid = (v: View) => ({ x: (w / 2 - v.x) / v.k, y: (h / 2 - v.y) / v.k });
    const a = mid(from), b = mid(to);
    const step = (t: number) => {
      const u = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - (1 - u) ** 3;
      const k = from.k * (to.k / from.k) ** e;
      const f = Math.abs(to.k - from.k) < 1e-6 ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k);
      view.current = { k, x: w / 2 - (a.x + (b.x - a.x) * f) * k, y: h / 2 - (a.y + (b.y - a.y) * f) * k };
      camera();
      if (u < 1) { refreshSoon(); anim.current = requestAnimationFrame(step); } else end();
    };
    anim.current = requestAnimationFrame(step);
  }, [camera, refresh, refreshSoon]);

  // New centre, pattern or branches: keep every skill where the eye last saw it, then let it move to its new place.
  const last = useRef<{ focusId: string; pattern: Pattern; kids: number } | undefined>(undefined);
  useLayoutEffect(() => {
    if (!size.current.w && svg.current) size.current = { w: svg.current.clientWidth, h: svg.current.clientHeight };
    if (!size.current.w) return;
    cancelAnimationFrame(anim.current);
    const before = last.current, old = view.current;
    const reframe = !before || before.focusId !== focusId || before.pattern !== pattern || before.kids !== root.kids.length;
    last.current = { focusId, pattern, kids: root.kids.length };
    const next = reframe ? fitted(lay) : old;
    const f = old.k / next.k, shift = (v: number, axis: 'x' | 'y') => (v * old.k + old[axis] - next[axis]) / next.k;
    const start = new Map<string, Pos>();
    let moved = false;
    for (const [id, q] of lay) {
      const was = pos.current.get(id);
      const up = q.parent ? start.get(q.parent) : undefined;
      const from: Pos = was
        ? { x: shift(was.x, 'x'), y: shift(was.y, 'y'), s: was.s * f, sx: shift(was.sx, 'x'), sy: shift(was.sy, 'y'), cx: shift(was.cx, 'x'), cy: shift(was.cy, 'y') }
        : up && before ? { x: up.x, y: up.y, s: q.s * 0.2, sx: up.x, sy: up.y, cx: up.x, cy: up.y } : q;
      start.set(id, from);
      moved ||= KEYS.some((key) => Math.abs(from[key] - q[key]) > 1e-3);
    }
    view.current = next;
    camera();
    const settle = () => { pos.current = new Map(lay); place(); refresh(); };
    if (!moved || !before || motionOff() || document.hidden) { settle(); return; }
    pos.current = start;
    refresh();
    place();
    const t0 = performance.now();
    const step = (t: number) => {
      const u = Math.min(1, Math.max(0, (t - t0) / 720)), e = 1 - (1 - u) ** 4;
      // Only what is on screen moves; the rest jumps at the end.
      const ids = new Set([...nodes.current.keys(), ...edges.current.keys()]);
      for (const id of ids) {
        const a = start.get(id), b = lay.get(id);
        if (!a || !b) continue;
        pos.current.set(id, Object.fromEntries(KEYS.map((key) => [key, a[key] + (b[key] - a[key]) * e])) as unknown as Pos);
      }
      place();
      if (u < 1) anim.current = requestAnimationFrame(step); else settle();
    };
    anim.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(anim.current);
  }, [lay, root, focusId, pattern, camera, place, refresh, fitted]);
  useLayoutEffect(place, [shown, place]);
  useEffect(refresh, [lang, p.hintId, refresh]);

  useEffect(() => {
    const el = svg.current!;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || (w === size.current.w && h === size.current.h)) return;
      size.current = { w, h };
      view.current = fitted(current.current.lay);
      camera(); refresh();
    });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(anim.current); clearTimeout(refreshTimer.current); };
  }, [camera, fitted, refresh]);

  const zoomAt = useCallback((f: number, cx: number, cy: number) => {
    const v = view.current, k = Math.min(900, Math.max(fitK.current * 0.35, v.k * f)), g = k / v.k;
    view.current = { k, x: cx - (cx - v.x) * g, y: cy - (cy - v.y) * g };
    camera(); refreshSoon();
  }, [camera, refreshSoon]);

  useImperativeHandle(p.ref, () => ({
    zoom: (f) => { const w = size.current.w - cover.current.r, h = size.current.h - cover.current.b, v = view.current, k = Math.min(900, Math.max(fitK.current * 0.35, v.k * f)), g = k / v.k; glide({ k, x: w / 2 - (w / 2 - v.x) * g, y: h / 2 - (h / 2 - v.y) * g }, 240); },
    fit: () => glide(fitted(current.current.lay)),
    show: (id) => {
      const q = current.current.lay.get(id), w = size.current.w - cover.current.r, h = size.current.h - cover.current.b;
      if (!q) return;
      const k = Math.max(fitK.current, 1.05 / q.s);
      glide({ k, x: w / 2 - q.x * k, y: h / 2 - q.y * k });
    },
  }), [glide, fitted]);

  // The panel opens over the map. An untouched view makes room for it; a view the user chose only moves if the selected skill is hidden.
  const { r: coverR, b: coverB } = p.covered, selectedId = p.selectedId;
  useEffect(() => {
    if (!size.current.w) return;
    const v = view.current, rest = resting.current, q = current.current.lay.get(selectedId);
    const closed = fold.current, was = fitK.current;
    let next = fitted(current.current.lay);
    // Making room must not close the ring that was open: then the map keeps its size and slides until the selected skill is free.
    if (size.current.w >= 640 && rest && fold.current && !closed) {
      const b = bounds(current.current.lay, 2), w = size.current.w - coverR, k = rest.k, at = q ? q.x * k + rest.x : 0;
      fold.current = 0; fitK.current = was;
      next = resting.current = { ...rest, x: !q || (at > 100 && at < w - 140) ? rest.x : Math.min(Math.max(w / 2 - q.x * k, w - 124 - b.x1 * k), 124 - b.x0 * k) };
    }
    if (size.current.w >= 640 && rest && Math.abs(v.k / rest.k - 1) < 1e-6 && Math.hypot(v.x - rest.x, v.y - rest.y) < 1) { if (Math.hypot(v.x - next.x, v.y - next.y) > 1) glide(next, 420); return; }
    if (!q) return;
    const w = size.current.w - coverR, h = size.current.h - coverB, sx = q.x * v.k + v.x, sy = q.y * v.k + v.y;
    const dx = sx > w - 70 ? w / 2 - sx : 0, dy = sy > h - 60 ? (coverB ? Math.max(200, h * 0.72) : h / 2) - sy : 0;
    if (dx || dy) glide({ ...v, x: v.x + dx, y: v.y + dy }, 420);
  }, [coverR, coverB, selectedId, fitted, glide]);

  // Wheel, drag and pinch.
  const touch = useRef(new Map<number, { x: number; y: number }>()), dragged = useRef(false), tap = useRef({ id: '', at: 0 });
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(anim.current);
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoomAt]);
  const down = (e: React.PointerEvent) => {
    if (e.button) return;
    if (!touch.current.size) dragged.current = false;
    touch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: React.PointerEvent) => {
    const was = touch.current.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    if (!dragged.current && Math.hypot(now.x - was.x, now.y - was.y) < 6) return;
    if (!dragged.current) { dragged.current = true; svg.current!.setPointerCapture(e.pointerId); svg.current!.classList.add('dragging'); cancelAnimationFrame(anim.current); }
    const other = [...touch.current].find(([id]) => id !== e.pointerId)?.[1];
    touch.current.set(e.pointerId, now);
    if (other) {
      const r = svg.current!.getBoundingClientRect();
      zoomAt(Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)), (now.x + other.x) / 2 - r.left, (now.y + other.y) / 2 - r.top);
    }
    const half = other ? 2 : 1;
    view.current = { ...view.current, x: view.current.x + (now.x - was.x) / half, y: view.current.y + (now.y - was.y) / half };
    camera(); refreshSoon();
  };
  const up = (e: React.PointerEvent) => { touch.current.delete(e.pointerId); if (!touch.current.size) svg.current!.classList.remove('dragging'); };

  const { onSelect, onFocus, onUp } = p;
  // Measured when the finger or mouse clicked, not when a busy computer got round to it. `detail` follows the double-click speed set in the system.
  const click = useCallback((id: string, e: React.MouseEvent) => {
    if (dragged.current) return;
    const twice = tap.current.id === id && (e.detail > 1 || e.timeStamp - tap.current.at < 380);
    tap.current = { id: twice ? '' : id, at: e.timeStamp };
    if (twice) onFocus(id); else onSelect(id);
  }, [onSelect, onFocus]);
  const key = useCallback((e: React.KeyboardEvent, id: string) => {
    const q = current.current.lay.get(id);
    if (!q || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onFocus(id); return; }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    // Arrow keys go to the nearest visible skill in that direction, which works in every pattern.
    const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    let best = '', least = Infinity;
    for (const other of nodes.current.keys()) {
      const o = current.current.lay.get(other);
      if (!o || other === id) continue;
      const vx = o.x - q.x, vy = o.y - q.y, along = vx * dx + vy * dy;
      const cost = along <= 0 ? Infinity : along + Math.abs(vx * dy + vy * dx) * 2;
      if (cost < least) { least = cost; best = other; }
    }
    if (best) { onSelect(best); nodes.current.get(best)?.focus(); }
  }, [onFocus, onSelect]);

  // Completion: a bloom, a few soft shards and a light that runs to the parent.
  const party = useStore((s) => s.celebration), seen = useRef(party?.id);
  useEffect(() => {
    if (!party || party.id === seen.current) return;
    seen.current = party.id;
    const q = pos.current.get(party.nodeId), g = fx.current;
    if (party.mapId !== map.id || !q || !g || motionOff()) return;
    const el = (tag: string, attrs: Record<string, string | number>) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const a in attrs) n.setAttribute(a, String(attrs[a])); g.append(n); return n; };
    const run = (n: Element, frames: Keyframe[], ms: number, delay = 0) => { n.animate(frames, { duration: ms, delay, easing: 'cubic-bezier(.15,.75,.25,1)', fill: 'both' }).onfinish = () => n.remove(); };
    const r = RADIUS * q.s, origin = { transformBox: 'fill-box', transformOrigin: 'center' };
    const bloom = el('circle', { cx: q.x, cy: q.y, r: r * 1.2, fill: 'var(--gold)' }) as SVGCircleElement;
    Object.assign(bloom.style, origin);
    run(bloom, [{ transform: 'scale(.8)', opacity: 0.55 }, { transform: `scale(${party.big ? 3.4 : 2.4})`, opacity: 0 }], 800);
    for (let i = 0; i < (party.big ? 18 : 10); i++) {
      const a = (i / (party.big ? 18 : 10)) * 6.283 + Math.random() * 0.3, d = r * (2 + Math.random() * 2.1), z = r * (0.09 + Math.random() * 0.12);
      const shard = el('path', { d: `M${q.x} ${q.y - z * 1.5}l${z} ${z * 1.5}l${-z} ${z * 1.5}l${-z} ${-z * 1.5}z`, fill: i % 3 ? 'var(--gold)' : 'var(--ink)' }) as SVGPathElement;
      Object.assign(shard.style, origin);
      run(shard, [{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(${90 + Math.random() * 90}deg)`, opacity: 0 }], 850);
    }
    const line = edges.current.get(party.nodeId);
    if (line) {
      const light = el('path', { d: line.getAttribute('d')!, fill: 'none', stroke: 'var(--gold)', 'stroke-width': 11 * q.s, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': '18 200' });
      run(light, [{ strokeDashoffset: -100, opacity: 1 }, { strokeDashoffset: 18, opacity: 0.2 }], 650, 160);
    }
  }, [party, map.id]);

  const visible = shown.filter((s) => lay.has(s.id));
  return (
    <>
      <svg ref={svg} className="map-svg" role="group" aria-label={p.label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onKeyDown={(e) => { if (e.key === 'Backspace') onUp(); }}>
        <g ref={world}>
          {deco.strands.map((d, i) => <path key={i} className="strand" d={d} />)}
          {deco.rungs.map(([x1, y1, x2, y2], i) => <line key={i} className="rung" {...{ x1, y1, x2, y2 }} />)}
          {!!deco.hex && visible.map((s) => { const q = lay.get(s.id)!; return q.depth < 3 && <polygon key={s.id} className="cell" points={[0, 1, 2, 3, 4, 5].map((i) => `${q.x + deco.hex * Math.cos((i * Math.PI) / 3)},${q.y + deco.hex * Math.sin((i * Math.PI) / 3)}`).join(' ')} />; })}
          <g>
            {visible.map((s) => {
              const q = lay.get(s.id)!, st = ev.nodes.get(s.id)!.status;
              if (!q.parent || (deco.hex && q.depth < 3)) return null;
              return <path key={s.id} ref={(el) => { if (el) edges.current.set(s.id, el); else edges.current.delete(s.id); }} data-hue={q.hue < 0 ? -1 : q.hue % 8} className={`edge ${st === 'locked' ? 'locked' : st === 'available' ? 'idle' : ''}`} />;
            })}
          </g>
          <g>
            {p.growing && [0, 1, 2].map((i) => <circle key={i} className="grow-pulse" r={RADIUS * 1.4} fill="none" stroke="var(--accent)" strokeWidth={5} style={{ animationDelay: `${i * 0.42}s`, transformOrigin: `${lay.get(focusId)!.x}px ${lay.get(focusId)!.y}px` }} cx={lay.get(focusId)!.x} cy={lay.get(focusId)!.y} />)}
            {/* The one that carries the "next" sign is drawn last, so that no neighbour covers it. */}
            {[...visible.filter((s) => s.id !== p.hintId), ...visible.filter((s) => s.id === p.hintId)].map((s) => {
              const q = lay.get(s.id)!, e = ev.nodes.get(s.id)!, title = tx(map.nodes[s.id]!.title, lang);
              return <Bubble key={s.id} id={s.id} hue={q.hue < 0 ? -1 : q.hue % 8} pct={e.pct} status={e.status} crowns={e.crowns} branch={e.size > 0} hidden={s.hidden} hex={!!deco.hex && q.depth < 3} name={s.name}
                mark={p.mates.length ? markOf(p.mates, s.id) : ''} on={s.id === p.selectedId} hint={s.id === p.hintId ? p.hintText : ''} spot={s.spot} hintK={s.id === p.hintId ? Math.round((0.68 / s.z) * 20) / 20 : 0} aria={`${title}, ${p.statusName(e.status)}, ${e.pct}%${p.mates.some((m) => m.finished.has(s.id)) ? `, ${p.also(p.mates.filter((m) => m.finished.has(s.id)).map((m) => m.name).join(', '))}` : ''}`} register={nodes.current} click={click} press={key} />;
            })}
          </g>
          <g ref={fx} pointerEvents="none" />
        </g>
      </svg>
      {lay.size > 3 && !p.alone && <svg className="pointer-events-none absolute bottom-4 left-4 hidden h-24 w-36 rounded-xl bg-raise/90 p-1.5 lg:block" viewBox={`${box.x0 - 60} ${box.y0 - 60} ${box.x1 - box.x0 + 120} ${box.y1 - box.y0 + 120}`} aria-hidden>
        {[...lay].filter(([, q]) => q.depth < 3).map(([id, q]) => <circle key={id} data-hue={q.hue < 0 ? -1 : q.hue % 8} cx={q.x} cy={q.y} r={44 * q.s} fill="var(--hue)" opacity={ev.nodes.get(id)!.status === 'locked' ? 0.4 : 1} />)}
        <rect ref={mini} fill="none" stroke="var(--ink)" strokeWidth={9} rx={14} />
      </svg>}
    </>
  );
}

const CHECK = 'M-14 1L-4 11L15 -11', LOCK = 'M-11 -2h22v15h-22zM-7 -2v-5a7 7 0 0 1 14 0v5', PLAY = 'M-7 -11L12 0L-7 11z', AGAIN = 'M13 -4A14 14 0 1 0 14 5M14 -13v9h-9';
interface BubbleProps {
  id: string; hue: number; pct: number; status: Status; crowns: number; branch: boolean; hidden: number; hex: boolean; name: Name | undefined; mark: string; on: boolean; hint: string; hintK: number; spot: Spot | undefined; aria: string;
  register: Map<string, SVGGElement>; click(id: string, e: React.MouseEvent): void; press(e: React.KeyboardEvent, id: string): void;
}
const same = (a?: Name, b?: Name) => a === b || (!!a && !!b && a.side === b.side && Math.abs((a.dx ?? 0) - (b.dx ?? 0)) < 0.5 && Math.abs(a.fs - b.fs) < 0.3 && a.lines.join() === b.lines.join());
const Bubble = memo(function Bubble(b: BubbleProps) {
  const done = b.status === 'completed' || b.status === 'review', y = b.hex ? -14 : 0, r = b.hex ? 30 : RADIUS;
  const glyph = b.status === 'locked' ? LOCK : b.status === 'review' ? AGAIN : done ? CHECK : !b.branch && b.pct === 0 ? PLAY : '';
  const n = b.name;
  const base = n && (n.side === 'd' ? y + r + 15 + n.fs * 0.85 : n.side === 'u' ? -47 - (n.lines.length - 1) * n.fs * 1.08 : -((n.lines.length - 1) * n.fs * 1.08) / 2 + n.fs * 0.34);
  const x = n?.side === 'r' ? 49 : n?.side === 'l' ? -49 : n?.dx ?? 0;
  return (
    <g ref={(el) => { if (el) b.register.set(b.id, el); else b.register.delete(b.id); }} className={`node ${b.status} ${done ? 'done' : ''} ${b.on ? 'on' : ''}`} data-hue={b.hue} data-id={b.id}
      role="button" tabIndex={b.on ? 0 : -1} aria-label={b.aria} aria-pressed={b.on} onClick={(e) => b.click(b.id, e)} onKeyDown={(e) => b.press(e, b.id)}>
      <g className="pop">
        <g transform={`translate(0 ${y})`}>
          <circle className="ring" r={r + 13} />
          <circle className="track" r={r + 7} />
          <circle className="arc" r={r + 7} pathLength={100} strokeDasharray={`${b.pct} 100`} transform="rotate(-90)" style={b.pct ? undefined : { display: 'none' }} />
          <circle className="under" r={r - 1} cy={3} />
          <g className="press"><circle className="face" r={r - 2} cy={-3} />
            {glyph ? <path className="glyph" d={glyph} transform="translate(0 -3)" /> : <text className="num" y={5}>{b.pct}%</text>}
          </g>
          {b.crowns > 0 && <g transform={`translate(${r * 0.86} ${r * 0.72})`}><path className="crown" d="M-15 9L-17 -9L-7 -2L0 -13L7 -2L17 -9L15 9z" /><text className="crown-t" y={7}>{b.crowns}</text></g>}
          {b.mark && (() => { const m = markParts(b.mark); return <g className="pal" data-hue={m.hue} transform={`translate(${r * 0.8} ${-r * 0.82})`}><circle r={12} /><text y={5}>{m.text}</text></g>; })()}
          {b.hidden > 0 && <g transform={`translate(${-r * 0.86} ${r * 0.78})`}><rect className="more" x={-18} y={-12} width={36} height={24} rx={12} /><text className="more-t" y={5}>+{b.hidden}</text></g>}
        </g>
        {n && <text className="name" fontSize={n.fs} strokeWidth={n.fs * 0.32} textAnchor={n.side === 'r' ? 'start' : n.side === 'l' ? 'end' : 'middle'}>{n.lines.map((l, i) => <tspan key={i} x={x} y={base! + i * n.fs * 1.08}>{l}</tspan>)}</text>}
      </g>
      {b.hint && <g transform={(() => {
        const wide = b.hint.length * 6.6 + 14, side = b.spot?.side, gap = b.spot?.gap ?? 0;
        return side === 'd' ? `translate(0 ${y + r + 14 + gap}) scale(${b.hintK}) translate(0 30)` : side === 'l' ? `translate(${-r - 12 - gap} ${y}) scale(${b.hintK}) translate(${-wide - 10} 2)`
          : side === 'r' ? `translate(${r + 12 + gap} ${y}) scale(${b.hintK}) translate(${wide + 10} 2)` : `translate(0 ${y - r - 12 - gap}) scale(${b.hintK}) translate(0 -26)`;
      })()} pointerEvents="none"><g className="bob"><rect x={-b.hint.length * 6.6 - 14} y={-20} width={b.hint.length * 13.2 + 28} height={36} rx={12} fill="var(--ink)" />
        <path d={b.spot?.side === 'd' ? 'M-8 -18L0 -28L8 -18z' : b.spot?.side === 'l' ? `M${b.hint.length * 6.6 + 13} -10l10 8-10 8z` : b.spot?.side === 'r' ? `M${-b.hint.length * 6.6 - 13} -10l-10 8 10 8z` : 'M-8 14L0 24L8 14z'} fill="var(--ink)" /><text textAnchor="middle" y={5} fontSize={19} fontWeight={900} fill="var(--bg)">{b.hint}</text></g></g>}
    </g>
  );
}, (a, b) => a.id === b.id && a.hue === b.hue && a.pct === b.pct && a.status === b.status && a.crowns === b.crowns && a.branch === b.branch && a.hidden === b.hidden && a.hex === b.hex && a.on === b.on && a.hint === b.hint && a.hintK === b.hintK && a.spot?.side === b.spot?.side && a.spot?.gap === b.spot?.gap && a.aria === b.aria && a.click === b.click && a.press === b.press && same(a.name, b.name));
