import { create } from 'zustand';
import { completionXp, XP } from '../domain/game.ts';
import { PATTERNS, type Pattern } from '../domain/layout.ts';
import { NO_PROFILE, type Profile } from '../domain/profile.ts';
import { withTexts } from '../domain/languages.ts';
import { emptyProgress } from '../domain/progress.ts';
import { descendantsOf, graft, newId, prune, type Proposal } from '../domain/tree.ts';
import type { ActivityEvent, Evidence, EventKind, Lang, MapProgress, NodeProgress, SkillMap, SkillNode, Source } from '../domain/types.ts';
import { fromBackup, toBackup, type Data } from './backup.ts';
import { better } from '../domain/tries.ts';
import { borrow, merge, mergeMap, mergeProgress, unionEvents } from './merge.ts';
import { clearAll, load, loadAll, saveMany } from './db.ts';

export interface Settings {
  lang: Lang;
  theme: 'dark' | 'light' | 'system';
  pattern: Pattern;
  sound: boolean;
  volume: number;
  soundStyle: 'glass' | 'soft' | 'click';
  motion: 'system' | 'full' | 'off';
  practice: boolean;
  /** Friends' marks on the map and the path. */
  marks: boolean;
  optional: boolean;
}
const DEFAULTS: Settings = { lang: 'en', theme: 'dark', pattern: 'radial', sound: true, volume: 0.25, soundStyle: 'glass', motion: 'system', marks: true, practice: true, optional: false };
const SETTINGS_KEY = 'atlarea.settings';

/** Nobody chose anything in this browser yet, so the first thing to ask is the language. */
export const firstVisit = () => { try { return localStorage.getItem(SETTINGS_KEY) === null; } catch { return false; } };

function readSettings(): Settings {
  try {
    const s = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>) };
    if (!PATTERNS.includes(s.pattern)) s.pattern = 'radial';
    if (!['az', 'en', 'tr'].includes(s.lang)) s.lang = 'en';
    return s;
  } catch { return DEFAULTS; }
}

export type ToastKind = 'borrowed' | 'timed' | 'timedShort' | 'interviewed' | 'completed' | 'known' | 'whole' | 'redone' | 'reopened' | 'practiced' | 'reviewed' | 'chest' | 'grown' | 'nothingNew' | 'removed' | 'undone' | 'evidence' | 'saveFailed';
export interface Toast { id: number; kind: ToastKind; xp?: number; count?: number; undo?: boolean; redo?: boolean }
export interface Celebration { id: number; mapId: string; nodeId: string; big: boolean }

interface State extends Data {
  ready: boolean;
  lastMapId?: string;
  settings: Settings;
  toast?: Toast;
  celebration?: Celebration;
  /** `whole` marks an import: undoing it puts the old history back instead of adding an opposite event. */
  history: (Data & { whole?: true })[];
  /** What was undone, newest last. The next change of any kind empties it. */
  future: (Data & { whole?: true })[];
  init(): Promise<void>;
  /** Stored data could not be read. Nothing is saved then, or it would be replaced by an empty start. */
  unreadable: boolean;
  set(patch: Partial<Settings>): void;
  touch(mapId: string): void;
  addMap(map: SkillMap): void;
  patchMap(mapId: string, patch: Partial<Pick<SkillMap, 'goal' | 'weeklyHours' | 'due' | 'openLevel' | 'langs' | 'keep'>>): void;
  /** Adds translations. The texts that are there stay as they are. */
  addTexts(mapId: string, lang: Lang, dict: ReadonlyMap<string, string>): void;
  removeMap(mapId: string): void;
  grow(mapId: string, parentId: string, proposals: Proposal[], source: Source): number;
  patchNode(mapId: string, nodeId: string, patch: Partial<Pick<SkillNode, 'title' | 'summary' | 'objectives' | 'practices' | 'leaf' | 'tier' | 'level'>>): void;
  removeNode(mapId: string, nodeId: string): void;
  /** `all` also marks every skill below as known. It earns nothing extra, because nothing was learned here. */
  complete(mapId: string, nodeId: string, known?: boolean, all?: boolean): void;
  reopen(mapId: string, nodeId: string): void;
  learn(mapId: string, nodeId: string, learned: number): void;
  practice(mapId: string, nodeId: string): void;
  review(mapId: string, nodeId: string): void;
  record(mapId: string, nodeId: string, patch: Pick<NodeProgress, 'note'> | Pick<NodeProgress, 'selfLevel'>): void;
  /** Minutes from the study timer. */
  addTime(mapId: string, nodeId: string, day: string, minutes: number): void;
  /** Weak skills become due for review, strong ones count as reviewed. */
  interviewed(mapId: string, weak: string[], strong: string[]): void;
  /** Keeps a checked practice answer: always as the latest, and as the best one if it is. */
  tried(mapId: string, nodeId: string, key: string, score: number, answer: string): void;
  hinted(mapId: string, nodeId: string, key: string, words: string[]): void;
  /** Takes over what a friend added to the same map. Returns how much. */
  borrow(mapId: string, theirs: SkillMap): number;
  addEvidence(mapId: string, nodeId: string, e: Omit<Evidence, 'id' | 'at'>): void;
  removeEvidence(mapId: string, nodeId: string, id: string): void;
  openChest(mapId: string, nodeId: string, key: string): void;
  saveProfile(patch: Partial<Omit<Profile, 'updatedAt'>>): void;
  undo(): void;
  redo(): void;
  exportData(): string;
  importData(raw: string): boolean;
  /** What another device changed. Undo cannot reach back past it. */
  replaceData(next: Data): void;
  wipe(): Promise<void>;
  dismiss(id: number): void;
}

let tick = 0;
const HISTORY = 100;

export const useStore = create<State>()((set, get) => {
  const data = (s: State): Data => ({ maps: s.maps, progress: s.progress, events: s.events, chests: s.chests, profile: s.profile });
  const event = (kind: EventKind, mapId: string, nodeId: string, xp: number): ActivityEvent => ({ id: newId('e'), at: Date.now(), kind, mapId, nodeId, xp });
  const toast = (kind: ToastKind, extra: Partial<Toast> = {}): Toast => ({ id: ++tick, kind, ...extra });
  const remember = (s: State) => ({ history: [...s.history.slice(1 - HISTORY), data(s)], future: [] });
  const node = (s: State, mapId: string, nodeId: string): NodeProgress => s.progress[mapId]?.[nodeId] ?? emptyProgress();
  const put = (s: State, mapId: string, nodeId: string, p: NodeProgress) => ({ progress: { ...s.progress, [mapId]: { ...s.progress[mapId], [nodeId]: p } } });
  /** Notes, the own opinion, measured time and checked answers are not steps in the history, so going back or forth keeps them as they are now. */
  const keeping = (s: State, to: Data): Data['progress'] => {
    const out = { ...to.progress };
    for (const [mapId, nodes] of Object.entries(s.progress)) for (const [id, p] of Object.entries(nodes)) {
      const old = out[mapId]?.[id];
      if ((p.note === undefined && p.selfLevel === undefined && !p.time && !p.tries) || old === p || !to.maps[mapId]?.nodes[id]) continue;
      if (old && old.note === p.note && old.selfLevel === p.selfLevel && old.time === p.time && old.tries === p.tries) continue;
      out[mapId] = { ...out[mapId], [id]: { ...(old ?? emptyProgress()), ...(p.note === undefined ? {} : { note: p.note }), ...(p.selfLevel === undefined ? {} : { selfLevel: p.selfLevel }), ...(p.time ? { time: p.time } : {}), ...(p.tries ? { tries: p.tries } : {}) } };
    }
    return out;
  };
  const has = (s: State, mapId: string, nodeId: string) => !!s.maps[mapId]?.nodes[nodeId];

  return {
    ready: false, unreadable: false, maps: {}, progress: {}, events: [], chests: {}, history: [], future: [], settings: readSettings(),

    async init() {
      try {
        // A read can fail once, for example while another tab is being closed.
        await finishWrites();
        const all = await loadAll().catch(() => new Promise<void>((r) => setTimeout(r, 400)).then(loadAll));
        const maps: State['maps'] = {}, progress: State['progress'] = {};
        for (const [k, v] of all) {
          if (k.startsWith('map:')) maps[k.slice(4)] = v as SkillMap;
          if (k.startsWith('progress:')) progress[k.slice(9)] = v as MapProgress;
        }
        const meta = all.get('meta') as { lastMapId?: string } | undefined;
        set({ maps, progress, events: (all.get('events') as ActivityEvent[]) ?? [], chests: (all.get('chests') as State['chests']) ?? {}, profile: all.get('profile') as State['profile'], ...(meta?.lastMapId ? { lastMapId: meta.lastMapId } : {}) });
      } catch { set({ ready: true, unreadable: true }); return; }
      set({ ready: true });
      persist();
    },
    set(patch) {
      const settings = { ...get().settings, ...patch };
      set({ settings });
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Private mode: the choice lasts for this visit. */ }
    },
    touch: (mapId) => { if (get().lastMapId !== mapId && get().maps[mapId]) set({ lastMapId: mapId }); },
    addMap: (map) => set((s) => ({ ...remember(s), maps: { ...s.maps, [map.id]: map }, lastMapId: map.id, events: [...s.events, event('create', map.id, map.rootId, 0)] })),
    patchMap: (mapId, patch) => set((s) => (s.maps[mapId] ? { maps: { ...s.maps, [mapId]: { ...s.maps[mapId], ...patch, updatedAt: Date.now() } } } : s)),
    addTexts: (mapId, lang, dict) => set((s) => (s.maps[mapId] ? { maps: { ...s.maps, [mapId]: { ...withTexts(s.maps[mapId], lang, dict), updatedAt: Date.now() } } } : s)),
    removeMap: (mapId) => set((s) => {
      const { [mapId]: _m, ...maps } = s.maps;
      const { [mapId]: _p, ...progress } = s.progress;
      const next = Object.values(maps).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id;
      return { ...remember(s), maps, progress, lastMapId: s.lastMapId === mapId ? next : s.lastMapId, toast: toast('removed', { undo: true }) } as Partial<State>;
    }),
    grow(mapId, parentId, proposals, source) {
      const s = get();
      const map = s.maps[mapId];
      if (!map) return 0;
      const r = graft(map, parentId, proposals, source);
      if (!r.added.length) { set({ toast: toast('nothingNew') }); return 0; }
      set({ ...remember(s), maps: { ...s.maps, [mapId]: r.map }, events: [...s.events, event('expand', mapId, parentId, 0)], toast: toast('grown', { count: r.added.length, undo: true }) });
      return r.added.length;
    },
    patchNode: (mapId, nodeId, patch) => set((s) => {
      const map = s.maps[mapId], n = map?.nodes[nodeId];
      if (!map || !n) return s;
      return { maps: { ...s.maps, [mapId]: { ...map, updatedAt: Date.now(), nodes: { ...map.nodes, [nodeId]: { ...n, ...patch } } } } };
    }),
    removeNode: (mapId, nodeId) => set((s) => {
      const map = s.maps[mapId];
      if (!map || nodeId === map.rootId) return s;
      return { ...remember(s), maps: { ...s.maps, [mapId]: prune(map, [nodeId]) }, toast: toast('removed', { undo: true }) };
    }),

    complete: (mapId, nodeId, known = false, all = false) => set((s) => {
      const p = node(s, mapId, nodeId);
      if (!has(s, mapId, nodeId) || p.completedAt) return s;
      const map = s.maps[mapId]!;
      const below = all ? descendantsOf(map, nodeId).filter((n) => !s.progress[mapId]?.[n.id]?.completedAt) : [];
      const xp = known ? XP.known : completionXp(map, map.nodes[nodeId]!);
      const now = Date.now();
      const { known: _k, ...rest } = p;
      const own = Object.fromEntries(below.map((n) => { const was = node(s, mapId, n.id); return [n.id, { ...was, completedAt: now, startedAt: was.startedAt ?? now, known: true }]; }));
      return {
        ...remember(s), progress: { ...s.progress, [mapId]: { ...s.progress[mapId], ...own, [nodeId]: { ...rest, completedAt: now, startedAt: p.startedAt ?? now, ...(known ? { known } : {}) } } },
        events: [...s.events, event('complete', mapId, nodeId, xp)], toast: toast(all ? 'whole' : known ? 'known' : 'completed', { xp, undo: true, ...(all ? { count: below.length + 1 } : {}) }),
        celebration: { id: ++tick, mapId, nodeId, big: !known },
      };
    }),
    reopen: (mapId, nodeId) => set((s) => {
      const p = node(s, mapId, nodeId);
      if (!p.completedAt) return s;
      const paid = s.events.reduce((x, e) => (e.nodeId === nodeId && e.mapId === mapId && (e.kind === 'complete' || e.kind === 'reopen') ? x + e.xp : x), 0);
      const { completedAt: _c, known: _k, ...rest } = p;
      return { ...remember(s), ...put(s, mapId, nodeId, rest), events: [...s.events, event('reopen', mapId, nodeId, -paid)], toast: toast('reopened', { undo: true }) };
    }),
    learn: (mapId, nodeId, learned) => set((s) => {
      const p = node(s, mapId, nodeId);
      if (!has(s, mapId, nodeId) || p.learned === learned) return s;
      const { startedAt, ...rest } = p;
      return { ...remember(s), ...put(s, mapId, nodeId, { ...rest, learned, ...(learned > 0 ? { startedAt: startedAt ?? Date.now() } : {}) }), events: learned > p.learned ? [...s.events, event('learn', mapId, nodeId, 0)] : s.events };
    }),
    practice: (mapId, nodeId) => set((s) => {
      if (!has(s, mapId, nodeId)) return s;
      const p = node(s, mapId, nodeId);
      // Practising again is welcome, but only the first time pays, so XP cannot be farmed.
      const xp = p.practicedAt ? 0 : XP.practice;
      const now = Date.now();
      return {
        ...remember(s), ...put(s, mapId, nodeId, { ...p, practicedAt: now, startedAt: p.startedAt ?? now }), events: [...s.events, event('practice', mapId, nodeId, xp)],
        toast: toast('practiced', { xp, undo: true }), celebration: { id: ++tick, mapId, nodeId, big: false },
      };
    }),
    review: (mapId, nodeId) => set((s) => {
      const p = node(s, mapId, nodeId);
      if (!p.completedAt) return s;
      return {
        ...remember(s), ...put(s, mapId, nodeId, { ...p, reviews: p.reviews + 1, reviewedAt: Date.now() }), events: [...s.events, event('review', mapId, nodeId, XP.review)],
        toast: toast('reviewed', { xp: XP.review, undo: true }), celebration: { id: ++tick, mapId, nodeId, big: false },
      };
    }),
    record: (mapId, nodeId, patch) => set((s) => (has(s, mapId, nodeId) ? put(s, mapId, nodeId, { ...node(s, mapId, nodeId), ...patch }) : s)),
    addTime: (mapId, nodeId, day, minutes) => set((s) => {
      if (!has(s, mapId, nodeId)) return s;
      if (minutes < 1) return { toast: toast('timedShort') };
      const p = node(s, mapId, nodeId);
      return { ...put(s, mapId, nodeId, { ...p, time: { ...p.time, [day]: Math.min(1440, (p.time?.[day] ?? 0) + minutes) } }), toast: toast('timed', { count: minutes }) };
    }),
    tried: (mapId, nodeId, key, score, answer) => set((s) => {
      if (!has(s, mapId, nodeId)) return s;
      const p = node(s, mapId, nodeId), old = p.tries?.[key], at = Date.now(), best = better(old?.best, { score, answer: answer.slice(0, 12_000), at })!;
      return put(s, mapId, nodeId, { ...p, startedAt: p.startedAt ?? at, tries: { ...p.tries, [key]: { ...old, best, last: { score, at } } } });
    }),
    hinted: (mapId, nodeId, key, words) => set((s) => {
      if (!has(s, mapId, nodeId)) return s;
      const p = node(s, mapId, nodeId);
      return put(s, mapId, nodeId, { ...p, tries: { ...p.tries, [key]: { ...p.tries?.[key], hint: words } } });
    }),
    borrow: (mapId, theirs) => {
      const s = get(), mine = s.maps[mapId], r = mine && borrow(mine, theirs);
      if (!r?.added) return 0;
      set({ ...remember(s), maps: { ...s.maps, [mapId]: { ...r.map, updatedAt: Date.now() } }, toast: toast('borrowed', { count: r.added, undo: true }) });
      return r.added;
    },
    interviewed: (mapId, weak, strong) => set((s) => {
      const now = Date.now(), own = { ...s.progress[mapId] };
      for (const id of weak) if (own[id]?.completedAt) own[id] = { ...own[id], weakAt: now };
      for (const id of strong) if (own[id]?.completedAt) own[id] = { ...own[id], reviews: own[id].reviews + 1, reviewedAt: now };
      return { ...remember(s), progress: { ...s.progress, [mapId]: own }, toast: toast('interviewed', { count: weak.length, undo: true }) };
    }),
    addEvidence: (mapId, nodeId, e) => set((s) => {
      if (!has(s, mapId, nodeId)) return s;
      const p = node(s, mapId, nodeId);
      const xp = p.evidence.length ? 0 : XP.evidence;
      return {
        ...remember(s), ...put(s, mapId, nodeId, { ...p, evidence: [...p.evidence, { ...e, id: newId('v'), at: Date.now() }] }),
        events: [...s.events, event('evidence', mapId, nodeId, xp)], toast: toast('evidence', { xp, undo: true }),
      };
    }),
    removeEvidence: (mapId, nodeId, id) => set((s) => {
      const p = node(s, mapId, nodeId);
      const evidence = p.evidence.filter((e) => e.id !== id);
      if (evidence.length === p.evidence.length) return s;
      // Give back the XP with the last piece, or adding and removing would pay again.
      const paid = evidence.length ? 0 : s.events.reduce((x, e) => (e.nodeId === nodeId && e.mapId === mapId && e.kind === 'evidence' ? x + e.xp : x), 0);
      return { ...remember(s), ...put(s, mapId, nodeId, { ...p, evidence }), events: [...s.events, { ...event('evidence', mapId, nodeId, -paid), undoes: id }], toast: toast('removed', { undo: true }) };
    }),
    openChest: (mapId, nodeId, key) => set((s) => {
      const id = `${mapId}/${key}`;
      if (s.chests[id]) return s;
      return { ...remember(s), chests: { ...s.chests, [id]: Date.now() }, events: [...s.events, event('chest', mapId, nodeId, XP.chest)], toast: toast('chest', { xp: XP.chest }) };
    }),
    saveProfile: (patch) => set((s) => ({ profile: { ...NO_PROFILE, ...s.profile, ...patch, updatedAt: Date.now() } })),
    undo: () => set((s) => {
      const last = s.history.at(-1);
      if (!last) return s;
      const future = [...s.future, { ...data(s), ...(last.whole ? { whole: true as const } : {}) }], told = toast('undone', { redo: true });
      if (last.whole) return { maps: last.maps, progress: keeping(s, last), chests: last.chests, events: last.events, history: s.history.slice(0, -1), future, toast: told };
      const extra = s.events.slice(last.events.length);
      const xp = extra.reduce((x, e) => x + e.xp, 0);
      const first = extra[0];
      const back = first && (xp || ['complete', 'reopen', 'learn', 'practice', 'review', 'evidence'].includes(first.kind))
        ? [{ ...event(first.kind === 'complete' ? 'reopen' : first.kind === 'reopen' ? 'complete' : first.kind, first.mapId, first.nodeId, -xp), undoes: first.id }] : [];
      return { maps: last.maps, progress: keeping(s, last), chests: last.chests, events: [...s.events, ...back], history: s.history.slice(0, -1), future, toast: told };
    }),
    redo: () => set((s) => {
      const next = s.future.at(-1);
      if (!next) return s;
      const history = [...s.history.slice(1 - HISTORY), { ...data(s), ...(next.whole ? { whole: true as const } : {}) }], future = s.future.slice(0, -1);
      if (next.whole) return { maps: next.maps, progress: keeping(s, next), chests: next.chests, events: next.events, history, future, toast: toast('redone', { undo: true }) };
      // The step counts again, as a new event: what is written down stays written down.
      const back = s.events.at(-1), first = back?.undoes && s.events.length > next.events.length ? next.events.find((e) => e.id === back.undoes) : undefined;
      return { maps: next.maps, progress: keeping(s, next), chests: next.chests, events: first ? [...s.events, event(first.kind, first.mapId, first.nodeId, -back!.xp)] : s.events, history, future, toast: toast('redone', { undo: true }) };
    }),
    exportData: () => toBackup(data(get())),
    importData(raw) {
      const next = fromBackup(raw);
      if (!next) return false;
      set((s) => ({ future: [], history: [...s.history.slice(1 - HISTORY), { ...data(s), whole: true }], ...merge(data(s), next), lastMapId: s.lastMapId ?? Object.values(next.maps).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id }) as Partial<State>);
      return true;
    },
    replaceData: (next) => set((s) => ({ profile: undefined, ...next, history: [], future: [], lastMapId: next.maps[s.lastMapId ?? ''] ? s.lastMapId : Object.values(next.maps).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id }) as Partial<State>),
    async wipe() {
      set({ maps: {}, progress: {}, events: [], chests: {}, profile: undefined, history: [], future: [], lastMapId: undefined } as Partial<State>);
      await clearAll();
    },
    dismiss: (id) => { if (get().toast?.id === id) set({ toast: undefined } as Partial<State>); },
  };
});

let started = false;
/** Ends once everything on screen is stored on this device. */
export let flushNow = async (): Promise<void> => {};
/** What was still being written when the page closed. Safari drops an unfinished write then, but localStorage is written at once. */
const UNFINISHED = 'atlarea.unfinished';
export async function finishWrites(): Promise<void> {
  try {
    const left = JSON.parse(localStorage.getItem(UNFINISHED) ?? 'null') as { put: [string, unknown][]; gone: string[] } | null;
    if (left) await saveMany(left.put, left.gone);
    localStorage.removeItem(UNFINISHED);
  } catch { /* No localStorage, or no room: the database still has everything up to the last step. */ }
}

/** Writes only what changed, shortly after it changed, and at once when the page is hidden. */
function persist() {
  if (started) return;
  started = true;
  const pick = (s: State) => ({ maps: s.maps, progress: s.progress, events: s.events, chests: s.chests, profile: s.profile, lastMapId: s.lastMapId });
  let saved = pick(useStore.getState());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('atlarea');

  /** Handed to the database, not confirmed yet. `undefined` means removed. */
  const open = new Map<string, unknown>();
  const flush = (): Promise<boolean> => {
    clearTimeout(timer); timer = undefined;
    const now = pick(useStore.getState());
    const put: [string, unknown][] = [], gone: string[] = [];
    for (const [prefix, a, b] of [['map:', now.maps, saved.maps], ['progress:', now.progress, saved.progress]] as const) {
      for (const k in a) if (a[k] !== b[k]) put.push([prefix + k, a[k]]);
      for (const k in b) if (!(k in a)) gone.push(prefix + k);
    }
    if (now.events !== saved.events) put.push(['events', now.events]);
    if (now.chests !== saved.chests) put.push(['chests', now.chests]);
    if (now.profile !== saved.profile) { if (now.profile) put.push(['profile', now.profile]); else gone.push('profile'); }
    if (now.lastMapId !== saved.lastMapId) put.push(['meta', { lastMapId: now.lastMapId }]);
    if (!put.length && !gone.length) return Promise.resolve(true);
    const before = saved;
    saved = now;
    const sent = new Map<string, unknown>([...put, ...gone.map((k): [string, unknown] => [k, undefined])]);
    for (const [k, v] of sent) open.set(k, v);
    const done = () => { for (const [k, v] of sent) if (open.get(k) === v) open.delete(k); };
    return saveMany(put, gone).then(() => { done(); if (!open.size) try { localStorage.removeItem(UNFINISHED); } catch { /* not there */ } channel?.postMessage({ keys: put.map(([k]) => k), gone }); return true; }, () => {
      saved = before; done();
      useStore.setState({ toast: { id: ++tick, kind: 'saveFailed' } });
      return false;
    });
  };
  flushNow = async () => { if (!(await flush())) throw new Error('could not store'); };
  useStore.subscribe(() => { timer ??= setTimeout(() => void flush(), 40); });
  addEventListener('pagehide', () => {
    void flush();
    if (open.size) try { localStorage.setItem(UNFINISHED, JSON.stringify({ put: [...open].filter(([, v]) => v !== undefined), gone: [...open].flatMap(([k, v]) => (v === undefined ? [k] : [])) })); } catch { /* no room */ }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });

  // A second tab picks up what the first one saved. What this tab has not saved yet is combined with it, not overwritten.
  channel?.addEventListener('message', async (m: MessageEvent<{ keys: string[]; gone: string[] }>) => {
    const values = await Promise.all(m.data.keys.map((k) => load(k)));
    const s = useStore.getState();
    const maps = { ...s.maps }, progress = { ...s.progress }, stored = { ...saved, maps: { ...saved.maps }, progress: { ...saved.progress } };
    const patch: Partial<State> = { maps, progress, history: [], future: [] };
    m.data.keys.forEach((k, i) => {
      const v = values[i];
      if (v === undefined) return;
      const id = k.slice(k.indexOf(':') + 1);
      if (k.startsWith('map:')) { const own = maps[id]; maps[id] = own && own !== saved.maps[id] ? mergeMap(own, v as SkillMap) : v as SkillMap; stored.maps[id] = v as SkillMap; }
      else if (k.startsWith('progress:')) { const own = progress[id]; progress[id] = own && own !== saved.progress[id] ? mergeProgress(own, v as MapProgress) : v as MapProgress; stored.progress[id] = v as MapProgress; }
      else if (k === 'events') { patch.events = s.events === saved.events ? v as ActivityEvent[] : unionEvents(s.events, v as ActivityEvent[]); stored.events = v as ActivityEvent[]; }
      else if (k === 'chests') { patch.chests = s.chests === saved.chests ? v as State['chests'] : { ...(v as State['chests']), ...s.chests }; stored.chests = v as State['chests']; }
      else if (k === 'profile') { patch.profile = stored.profile = v as State['profile']; }
    });
    for (const k of m.data.gone) {
      if (k === 'profile') { patch.profile = stored.profile = undefined; continue; }
      const id = k.slice(k.indexOf(':') + 1);
      if (k.startsWith('map:')) { delete maps[id]; delete stored.maps[id]; } else { delete progress[id]; delete stored.progress[id]; }
    }
    // Only what differs from the stored version is written by the save that follows.
    saved = stored;
    useStore.setState(patch);
  });
}
