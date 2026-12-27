export type Lang = 'az' | 'en' | 'tr';
/** A map may also be written in any other language, kept as the name its owner typed, such as "Deutsch". */
export type MapLang = Lang | (string & {});
/** A plain text is in the language of its map. A record holds the languages that exist so far. */
export type Text = string | Partial<Record<Lang, string>>;
export type Tier = 'core' | 'recommended' | 'optional';
export type Source = 'library' | 'ai' | 'document' | 'user';
export type Domain = 'web' | 'code' | 'language' | 'music' | 'art' | 'general';

export interface Practice {
  id: string;
  title: Text;
  detail: Text;
  criteria: Text[];
}

export interface SkillNode {
  id: string;
  /** The single canonical parent. Every other connection is a prerequisite. */
  parentId: string | null;
  title: Text;
  summary?: Text;
  objectives?: Text[];
  practices?: Practice[];
  tier: Tier;
  /** Index into SkillMap.levels. */
  level: number;
  hours: [number, number];
  prereqs: string[];
  order: number;
  source: Source;
  /** True when splitting further would only create filler. */
  leaf?: boolean;
}

export interface SkillMap {
  id: string;
  title: Text;
  domain: Domain;
  levels: Text[];
  rootId: string;
  nodes: Record<string, SkillNode>;
  source: Source;
  lang: MapLang;
  /** The languages its owner wants it in. New skills are translated into all of them. */
  langs?: Lang[];
  /** Languages the owner does not want to be asked about. */
  keep?: Lang[];
  goal?: string;
  known?: string;
  weeklyHours?: number;
  /** Exam or target day, YYYY-MM-DD in local time. */
  due?: string;
  /** Highest level the learner opened by hand. */
  openLevel?: number;
  createdAt: number;
  updatedAt: number;
  version: number;
}

export type EvidenceKind = 'project' | 'exam' | 'certificate' | 'link' | 'experience';
export interface Evidence {
  id: string;
  kind: EvidenceKind;
  text: string;
  url?: string;
  at: number;
}

/** One checked answer to a practice task. */
export interface Try { score: number; answer: string; at: number }
export interface Attempts {
  best?: Try;
  /** The latest result, without its text. */
  last?: { score: number; at: number };
  /** Key words to begin with, asked for once. */
  hint?: string[];
}

export interface NodeProgress {
  /** Learner-reported learning progress for a skill without branches, 0-90. */
  learned: number;
  startedAt?: number;
  practicedAt?: number;
  completedAt?: number;
  /** Marked as known before Skillexp: counts as done but earns almost no XP. */
  known?: boolean;
  reviews: number;
  reviewedAt?: number;
  /** An interview found it weak: due for review until the next one. */
  weakAt?: number;
  /** Minutes measured with the study timer, by day (YYYY-MM-DD in local time). */
  time?: Record<string, number>;
  /** Checked practice answers by task. */
  tries?: Record<string, Attempts>;
  selfLevel?: number;
  note?: string;
  evidence: Evidence[];
}
export type MapProgress = Record<string, NodeProgress>;

export type Status = 'locked' | 'available' | 'learning' | 'practiced' | 'completed' | 'review';

export type EventKind = 'complete' | 'reopen' | 'practice' | 'review' | 'learn' | 'chest' | 'create' | 'expand' | 'evidence';
/** Append-only. Undoing something appends the opposite event, so XP is always the plain sum. */
export interface ActivityEvent {
  id: string;
  at: number;
  kind: EventKind;
  mapId: string;
  nodeId: string;
  xp: number;
  /** The event, or the piece of evidence, that this one takes back. */
  undoes?: string;
}
