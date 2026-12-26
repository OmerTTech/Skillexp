/**
 * Pure geometry. A pattern places the centre, its branches and their branches; everything deeper is a
 * fan that looks for free space around its parent. Zooming in makes it large enough to read, which is
 * why branches multiply as you get closer and fold into their parent as you move away.
 */
export const PATTERNS = ['radial', 'galaxy', 'helix', 'tree', 'hive'] as const;
export type Pattern = (typeof PATTERNS)[number];

export interface LNode { id: string; optional: boolean; kids: LNode[] }
export interface Placed {
  x: number; y: number;
  /** Size relative to a branch of the centre. */
  s: number;
  /** Edge: start point and control point of a quadratic curve. */
  sx: number; sy: number; cx: number; cy: number;
  depth: number;
  /** Index of the branch it belongs to, for colour. -1 is the centre. */
  hue: number;
  parent: string | null;
  /** Direction pointing away from the centre, where its own branches open. */
  dir: number;
}
export type Layout = Map<string, Placed>;
export interface Decor { strands: string[]; rungs: [number, number, number, number][]; hex: number }

export const RADIUS = 34;
/** What is really drawn: the bubble with the ring around it. */
export const REACH = 47;
const SIZE = [1.4, 1, 0.66] as const;
/** The radial map has room to spare near its centre, so its main branches are bigger. */
const RADIAL_SIZE = [1.8, 1.35, 0.74] as const;
/** Cells are equal, so the centre stays inside its own. */
const HIVE_SIZE = [1.05, 0.95, 0.66] as const;
const TAU = Math.PI * 2;

interface Spot { x: number; y: number; dir: number; from?: string; cx?: number; cy?: number }
type Spots = Map<string, Spot>;

const polar = (r: number, a: number, stretch: number) => ({ x: r * Math.cos(a) * stretch, y: r * Math.sin(a) });

/** Divides a full circle in proportion to the weights, but never gives anyone less than `least`. */
function shareCircle(weights: number[], least: number): number[] {
  const out = weights.map(() => 0), open = new Set(weights.keys());
  let rest = TAU;
  for (;;) {
    const total = [...open].reduce((s, i) => s + weights[i]!, 0);
    const small = [...open].filter((i) => (total ? (weights[i]! / total) * rest : rest / open.size) < least);
    if (!small.length || small.length === open.size) {
      for (const i of open) out[i] = total && !small.length ? (weights[i]! / total) * rest : rest / open.size;
      return out;
    }
    for (const i of small) { out[i] = least; rest -= least; open.delete(i); }
  }
}

/** More second-layer skills than this no longer fit on one readable ring. */
const CROWD = 64;

function radial(root: LNode): Spots {
  const out: Spots = new Map([[root.id, { x: 0, y: 0, dir: 0 }]]);
  const n = root.kids.length;
  if (!n) return out;
  if (root.kids.reduce((sum, k) => sum + k.kids.length, 0) > CROWD) {
    // One ring for everyone would be so wide that nothing could be read, so each branch gathers its own around it.
    const r = Math.max(190, (n * 235) / TAU / 1.15);
    root.kids.forEach((k, i) => { const a = -Math.PI / 2 + (i / n) * TAU; out.set(k.id, { ...polar(r, a, 1.3), dir: a }); });
    return out;
  }
  const need = root.kids.map((k) => k.kids.length * (k.kids.length > 5 ? 62 : 84));
  let outer = 265, inner = 165, spans: number[] = [];
  // Every main branch gets room for its own circle first; what is left of the circle is shared by number of children.
  for (let i = 0; i < 8; i++) {
    inner = Math.max(165, outer * 0.5, (n * 122) / TAU);
    spans = shareCircle(need, 120 / inner);
    outer = Math.max(265, ...need.map((w, j) => w / (spans[j]! * 1.1)));
  }
  let a = -Math.PI / 2 - spans[0]! / 2;
  root.kids.forEach((k, i) => {
    const span = spans[i]!;
    out.set(k.id, { ...polar(inner, a + span / 2, 1.3), dir: a + span / 2 });
    k.kids.forEach((c, j) => {
      const m = a + ((j + 0.5) / k.kids.length) * span;
      // Neighbours step in and out a little so that long names have room.
      const r = Math.max(outer, inner + 120) + (k.kids.length > 5 && j % 2 ? 62 : 0);
      out.set(c.id, { ...polar(r, m, 1.3), dir: m });
    });
    a += span;
  });
  // Uneven branches can still end up too close at the seams: the whole map widens until every ring has its place.
  const top = [{ n: root.id, s: RADIAL_SIZE[0] as number }, ...root.kids.flatMap((k) => [{ n: k.id, s: RADIAL_SIZE[1] as number }, ...k.kids.map((c) => ({ n: c.id, s: RADIAL_SIZE[2] as number }))])].map((t) => ({ ...out.get(t.n)!, r: REACH * t.s * 1.05 }));
  let grow = 1;
  top.forEach((p, i) => { for (let j = i + 1; j < top.length; j++) { const q = top[j]!; grow = Math.max(grow, (p.r + q.r) / Math.max(1, Math.hypot(p.x - q.x, p.y - q.y))); } });
  if (grow > 1) for (const spot of out.values()) { spot.x *= grow; spot.y *= grow; }
  return out;
}

function galaxy(root: LNode): Spots {
  const out: Spots = new Map([[root.id, { x: 0, y: 0, dir: 0 }]]);
  const n = root.kids.length;
  const first = Math.max(175, (n * 122) / TAU);
  root.kids.forEach((k, i) => {
    const base = (i / n) * TAU - 1.9;
    out.set(k.id, { ...polar(first, base, 1.25), dir: base });
    let prev = { r: first, a: base, id: k.id };
    k.kids.forEach((c, j) => {
      const r = first + (j + 1) * Math.max(60, 380 / Math.max(6, k.kids.length));
      // Constant step along the arm, so arms never catch up with each other.
      const angle = prev.a + Math.min(0.46, 78 / prev.r);
      const spot = polar(r, angle, 1.25);
      const mid = polar((prev.r + r) / 2, (prev.a + angle) / 2, 1.25);
      const s = polar(prev.r, prev.a, 1.25);
      out.set(c.id, { ...spot, dir: angle + 1.15, from: prev.id, cx: 2 * mid.x - (s.x + spot.x) / 2, cy: 2 * mid.y - (s.y + spot.y) / 2 });
      prev = { r, a: angle, id: c.id };
    });
  });
  return out;
}

const HELIX_AMP = 180, HELIX_ROW = HELIX_AMP * 2 + 150;
/** A long helix is folded into rows, like a sentence, so that it fills the screen instead of becoming a thread. */
function helixShape(root: LNode) {
  const n = root.kids.length, w = Math.max(250, ...root.kids.map((k) => 96 * Math.ceil(k.kids.length / 2)));
  let cols = Math.max(1, n), best = 0;
  for (let c = 1; c <= n; c++) {
    const zoom = Math.min(1100 / (c * w + 200), 600 / (Math.ceil(n / c) * HELIX_ROW));
    if (zoom > best) { best = zoom; cols = c; }
  }
  const rows = Math.max(1, Math.ceil(n / cols));
  return { n, w, cols, rows, x: (i: number) => ((i % cols) - (cols - 1) / 2) * w, y: (row: number) => (row - (rows - 1) / 2) * HELIX_ROW };
}

function helix(root: LNode): Spots {
  const out: Spots = new Map();
  const { w, cols, x, y } = helixShape(root);
  out.set(root.id, { x: x(0) - w / 2 - 80, y: y(0), dir: Math.PI });
  root.kids.forEach((k, i) => {
    const cy = y(Math.floor(i / cols)), newRow = i > 0 && i % cols === 0;
    // The first section of a new row starts from its own left end; the link back to the root would cross the whole map.
    if (newRow) out.set(`${k.id}/row`, { x: x(i) - w / 2, y: cy, dir: 0 });
    out.set(k.id, { x: x(i), y: cy, dir: 0, from: newRow ? `${k.id}/row` : i ? root.kids[i - 1]!.id : root.id });
    // Children alternate between the strands, which keeps both sides equally full.
    for (const side of [-1, 1]) {
      const list = k.kids.filter((_, j) => (j % 2 ? 1 : -1) === side);
      list.forEach((c, j) => {
        const dx = (j - (list.length - 1) / 2) * Math.min(96, (w * 0.84) / list.length);
        out.set(c.id, { x: x(i) + dx, y: cy + side * HELIX_AMP * Math.cos((Math.PI * dx) / w), dir: (side * Math.PI) / 2 });
      });
    }
  });
  return out;
}

function tree(root: LNode): Spots {
  const out: Spots = new Map([[root.id, { x: 0, y: -330, dir: -Math.PI / 2 }]]);
  // Long branches wrap into a second column instead of growing without end.
  const per = Math.max(5, Math.ceil(Math.sqrt(root.kids.reduce((s, k) => s + k.kids.length, 0)) * 1.1));
  const cols = root.kids.map((k) => Math.max(1, Math.ceil(k.kids.length / per)));
  const total = cols.reduce((a, b) => a + b, 0);
  let col = -(total - 1) / 2;
  root.kids.forEach((k, i) => {
    const x = (col + (cols[i]! - 1) / 2) * 205;
    out.set(k.id, { x, y: -205, dir: Math.PI / 2, cx: x, cy: -330 });
    k.kids.forEach((c, j) => {
      const cc = Math.floor(j / per), row = j % per, cx = (col + cc) * 205, y = -100 + row * 92;
      out.set(c.id, { x: cx, y, dir: 0.55, from: row ? k.kids[j - 1]!.id : k.id, ...(row ? {} : { cx, cy: -190 }) });
    });
    col += cols[i]!;
  });
  return out;
}

export const HEX = 66;
function hive(root: LNode): Spots {
  const out: Spots = new Map([[root.id, { x: 0, y: 0, dir: 0 }]]);
  const n = root.kids.length;
  const count = 1 + n + root.kids.reduce((s, k) => s + k.kids.length, 0);
  const rings = Math.ceil(Math.sqrt(count / 3)) + 3;
  const unit = HEX * Math.sqrt(3);
  const cells: { x: number; y: number; used: boolean }[] = [];
  for (let q = -rings; q <= rings; q++) for (let r = -rings; r <= rings; r++) {
    if (q || r) cells.push({ x: HEX * 1.5 * q, y: unit * (r + q / 2), used: false });
  }
  const angle = (i: number) => (i / n) * TAU - Math.PI / 2;
  const off = (c: { x: number; y: number }, i: number) => {
    const d = Math.atan2(c.y, c.x) - angle(i);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  const take = (id: string, cost: (c: { x: number; y: number }) => number) => {
    let best = cells[0]!, least = Infinity;
    for (const c of cells) {
      if (c.used) continue;
      const v = cost(c);
      if (v < least) { least = v; best = c; }
    }
    best.used = true;
    out.set(id, { x: best.x, y: best.y, dir: Math.atan2(best.y, best.x) });
  };
  root.kids.forEach((k, i) => take(k.id, (c) => Math.hypot(c.x, c.y) / unit + off(c, i) * 0.9));
  const longest = Math.max(0, ...root.kids.map((k) => k.kids.length));
  for (let j = 0; j < longest; j++) root.kids.forEach((k, i) => {
    const c = k.kids[j];
    if (c) take(c.id, (cell) => Math.hypot(cell.x, cell.y * 1.25) / unit + off(cell, i) * 2.2);
  });
  return out;
}

const PLACE: Record<Pattern, (root: LNode) => Spots> = { radial, galaxy, helix, tree, hive };

interface Disc { x: number; y: number; r: number }

/**
 * Branches below the pattern open around their parent, first away from the centre. Every candidate place is
 * checked against what is already there, and the branches shrink until all of them fit, so nothing overlaps.
 */
function fan(parent: LNode, p: Placed, own: number, taken: Disc[], out: Layout): void {
  const n = parent.kids.length, reach = own * 3.4;
  const near = taken.filter((d) => (d.x !== p.x || d.y !== p.y) && Math.hypot(d.x - p.x, d.y - p.y) < reach + d.r);
  const free = (x: number, y: number, r: number) => near.every((d) => Math.hypot(d.x - x, d.y - y) >= d.r + r);
  // A branch with branches of its own keeps some space around it for them.
  const room = parent.kids.some((k) => k.kids.length) ? 1.45 : 1.1;
  const back = Math.atan2(p.sy - p.y, p.sx - p.x);
  let spots: { a: number; r: number }[] = [], s = p.s * 0.48;
  for (; s > p.s * 0.01; s *= 0.9) {
    spots = [];
    const disc = REACH * s * room;
    for (let row = 0; row < 3 && spots.length < n; row++) {
      const r = own * 1.12 + disc + row * disc * 1.9;
      if (r + disc > reach) break;
      const step = 2 * Math.asin(Math.min(1, disc / r)), most = Math.floor(TAU / step), left = n - spots.length;
      const shift = row % 2 || left % 2 === 0 ? 0.5 : 0;
      for (let i = 0; i < most && spots.length < n; i++) {
        const a = p.dir + (i % 2 ? -1 : 1) * (Math.ceil(i / 2) - (i % 2 ? shift : -shift)) * step;
        const toBack = Math.abs(Math.atan2(Math.sin(a - back), Math.cos(a - back)));
        if (Math.abs(a - p.dir) > Math.PI - step / 2 || toBack * r < disc) continue;
        if (free(p.x + r * Math.cos(a), p.y + r * Math.sin(a), disc)) spots.push({ a, r });
      }
    }
    if (spots.length === n) break;
  }
  // Only a pathological map gets here; its branches stay reachable by zooming in.
  for (let i = spots.length; i < n; i++) spots.push({ a: p.dir + (i / n) * TAU, r: own * 1.12 });
  spots.sort((u, v) => u.a - v.a);
  parent.kids.forEach((k, i) => {
    const { a, r } = spots[i]!, bend = p.dir + (a - p.dir) * 0.6;
    const x = p.x + r * Math.cos(a), y = p.y + r * Math.sin(a);
    out.set(k.id, { x, y, s, sx: p.x, sy: p.y, cx: p.x + r * 0.5 * Math.cos(bend), cy: p.y + r * 0.5 * Math.sin(bend), depth: p.depth + 1, hue: p.hue, parent: parent.id, dir: a });
    taken.push({ x, y, r: REACH * s * 1.04 });
  });
}

export function layout(root: LNode, pattern: Pattern): Layout {
  const spots = PLACE[pattern](root);
  const out: Layout = new Map();
  const put = (n: LNode, depth: 0 | 1 | 2, hue: number, parent: string | null) => {
    const spot = spots.get(n.id)!;
    const from = spots.get(spot.from ?? parent ?? n.id)!;
    out.set(n.id, {
      x: spot.x, y: spot.y, s: pattern === 'hive' ? HIVE_SIZE[depth] : (pattern === 'radial' ? RADIAL_SIZE : SIZE)[depth], sx: from.x, sy: from.y,
      cx: spot.cx ?? (from.x + spot.x) / 2, cy: spot.cy ?? (from.y + spot.y) / 2,
      depth, hue, parent, dir: spot.dir,
    });
  };
  put(root, 0, -1, null);
  root.kids.forEach((k, i) => {
    put(k, 1, i, root.id);
    for (const c of k.kids) if (spots.has(c.id)) put(c, 2, i, k.id);
  });
  // Layer by layer, so that large branches choose their place before small ones.
  const taken: Disc[] = [...out.values()].map((q) => ({ x: q.x, y: q.y, r: pattern === 'hive' ? HEX * 0.84 : REACH * q.s * 1.04 }));
  const crowded = root.kids.some((k) => k.kids.some((c) => !out.has(c.id)));
  let layer = crowded ? root.kids : root.kids.flatMap((k) => k.kids);
  // The names of the main branches are written below them and must stay readable.
  if (crowded) for (const k of root.kids) { const q = out.get(k.id)!; for (const dx of [-46, -15, 15, 46]) taken.push({ x: q.x + dx, y: q.y + REACH * q.s + 25, r: 25 }); }
  while (layer.length) {
    for (const n of layer) {
      const q = out.get(n.id)!;
      // The bubble of a hive cell sits above its centre, so its branches start further out.
      if (n.kids.length) fan(n, q, pattern === 'hive' && q.depth === 2 ? 38 : REACH * q.s, taken, out);
    }
    layer = layer.flatMap((n) => n.kids);
  }
  return out;
}

/** The two strands of the helix and the outline size of the hive, drawn behind the skills. */
export function decor(root: LNode, pattern: Pattern): Decor {
  if (pattern === 'hive') return { strands: [], rungs: [], hex: HEX };
  if (pattern !== 'helix' || !root.kids.length) return { strands: [], rungs: [], hex: 0 };
  const { n, w, cols, rows, x: at, y: rowY } = helixShape(root);
  const strands: string[] = [], rungs: Decor['rungs'] = [];
  for (let row = 0; row < rows; row++) {
    const count = Math.min(cols, n - row * cols), x0 = at(0) - w / 2, cy = rowY(row);
    const wave = (x: number) => HELIX_AMP * Math.cos((Math.PI * (x - at(0))) / w);
    for (const sign of [-1, 1]) {
      let d = '';
      for (let i = 0; i <= count * 20; i++) { const x = x0 + (i / 20) * w; d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${(cy + sign * wave(x)).toFixed(1)}`; }
      strands.push(d);
    }
    for (let i = 0; i < count * 8; i++) { const x = x0 + ((i + 0.5) / 8) * w; rungs.push([x, cy - wave(x), x, cy + wave(x)]); }
  }
  return { strands, rungs, hex: 0 };
}

export function bounds(l: Layout, maxDepth = 2): { x0: number; y0: number; x1: number; y1: number } {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of l.values()) {
    if (p.depth > maxDepth) continue;
    b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x);
    b.y0 = Math.min(b.y0, p.y); b.y1 = Math.max(b.y1, p.y);
  }
  return b;
}
