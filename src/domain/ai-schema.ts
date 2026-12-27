import { z } from 'zod';
import { mapLangShape } from './text-shape.ts';
import { marksOf, PART_KEYS } from './tries.ts';

/**
 * Model output is untrusted. What does not fit these shapes never reaches a map, but one bad entry or a few
 * too many must not cost the good ones: lists drop the broken entries and are cut at their limit.
 */
const some = <T extends z.ZodType>(item: T, max: number, least = 0) => z.array(z.unknown()).transform((list, ctx): z.output<T>[] => {
  const good = list.flatMap((x) => { const r = item.safeParse(x); return r.success ? [r.data] : []; }).slice(0, max);
  // Nothing usable in a list that was not empty is a broken answer, not an empty one.
  if (good.length < least || (list.length > 0 && !good.length)) { ctx.addIssue({ code: 'custom', message: 'no usable entries' }); return z.NEVER; }
  return good;
});
const text = (max: number) => z.string().transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, max));
const tier = z.enum(['core', 'recommended', 'optional']).catch('recommended');
const hours = z.tuple([z.coerce.number().min(0), z.coerce.number().min(0)]).optional().catch(undefined);

const base = {
  title: text(90).refine((s) => s.length > 0),
  summary: text(320).optional().catch(undefined),
  tier,
  level: z.coerce.number().int().min(0).max(9).catch(0),
  hours,
  after: some(z.string(), 8).catch([]),
  leaf: z.boolean().catch(false),
};
export const leafNode = z.object(base);
export const branchNode = z.object({ ...base, children: some(leafNode, 24).catch([]) });

export const mapAnswer = z.object({
  title: text(90),
  domain: z.enum(['web', 'code', 'language', 'music', 'art', 'general']).catch('general'),
  levels: some(text(24).refine(Boolean), 10).catch([]),
  nodes: some(branchNode, 24, 2),
});
export const expandAnswer = z.object({ nodes: some(leafNode, 32) });
export const studyAnswer = z.object({
  summary: text(500),
  objectives: some(text(200).refine(Boolean), 6, 1),
  practices: some(z.object({ title: text(90).refine(Boolean), detail: text(500), criteria: some(text(160).refine(Boolean), 5, 1) }), 4).catch([]),
});
export const reviewAnswer = z.object({
  feedback: text(700),
  losses: some(z.object({ part: z.enum(PART_KEYS), points: z.coerce.number().min(0).max(100), what: text(300).refine(Boolean) }), 16),
  total: z.coerce.number().min(0).max(100).optional().catch(undefined),
}).transform(({ feedback, losses, total }, ctx) => {
  // "Wrong" without a single named reason would count as a full score.
  if (!losses.length && total !== undefined && total < 95) { ctx.addIssue({ code: 'custom', message: 'points without a reason' }); return z.NEVER; }
  return { feedback, ...marksOf(losses) };
});
export const compareAnswer = z.object({ winner: z.coerce.number().int().min(1).max(2), reason: text(700).refine(Boolean) });
export const hintAnswer = z.object({ words: some(text(60).refine(Boolean), 5, 3) });
export const questionsAnswer = z.object({ questions: some(z.object({ skill: z.coerce.number().int().min(1), question: text(700).refine(Boolean) }), 10, 1) });
const VERDICT = z.enum(['strong', 'ok', 'weak']);
export const judgeAnswer = z.object({ summary: text(700).catch(''), results: some(z.object({ n: z.coerce.number().int().min(1), verdict: VERDICT, feedback: text(700) }), 10, 1) });
export type QuestionsAnswer = z.infer<typeof questionsAnswer>;
export type JudgeAnswer = z.infer<typeof judgeAnswer>;
/** Numbered, so that a text the model left out does not shift the others. */
export const translateAnswer = z.object({ texts: some(z.object({ n: z.coerce.number().int().min(1), text: text(1000).refine(Boolean) }), 100, 1) });
export type MapAnswer = z.infer<typeof mapAnswer>;
export type ExpandAnswer = z.infer<typeof expandAnswer>;
export type StudyAnswer = z.infer<typeof studyAnswer>;
export type TranslateAnswer = z.infer<typeof translateAnswer>;
export type ReviewAnswer = z.infer<typeof reviewAnswer>;
export type CompareAnswer = z.infer<typeof compareAnswer>;
export type HintAnswer = z.infer<typeof hintAnswer>;

const lang = mapLangShape;
const short = z.string().max(300);
export const requests = {
  map: z.object({
    title: z.string().trim().min(1).max(200), goal: z.string().max(1000).default(''), known: z.string().max(3000).default(''),
    levels: z.array(short).max(10).default([]), lang, material: z.string().max(200_000).default(''),
  }),
  expand: z.object({
    lang, map: short, goal: z.string().max(1000).default(''), path: z.array(short).max(40), node: short, level: z.number().int().min(0).max(9),
    levels: z.array(short).min(1).max(10), siblings: z.array(short).max(60).default([]), existing: z.array(short).max(60).default([]), elsewhere: z.array(short).max(120).default([]),
    /** The learner asks for parts although the skill looked small enough. */
    deeper: z.boolean().default(false),
  }),
  study: z.object({ lang, path: z.array(short).max(40), node: short, level: short, children: z.array(short).max(40).default([]) }),
  translate: z.object({ from: lang, to: lang, subject: short, texts: z.array(z.string().min(1).max(1000)).min(1).max(80) }),
  /** An interview takes two requests, whatever its length: all questions at once, then all answers at once. `seed` keeps a second interview from being the stored first one. */
  questions: z.object({ lang, map: short, goal: z.string().max(1000).default(''), skills: z.array(short).min(1).max(40), count: z.number().int().min(1).max(8), avoid: z.array(z.string().max(700)).max(24).default([]), seed: z.number().int().min(0).default(0) }),
  judge: z.object({ lang, map: short, goal: z.string().max(1000).default(''), items: z.array(z.object({ skill: short, question: z.string().min(1).max(700), answer: z.string().max(4000) })).min(1).max(8) }),
  review: z.object({ lang, node: short, task: z.string().max(1500), criteria: z.array(short).max(8), answer: z.string().trim().min(1).max(12_000) }),
  /** Two answers with the same score: which one is better, and why. */
  compare: z.object({ lang, node: short, task: z.string().max(1500), criteria: z.array(short).max(8), one: z.string().min(1).max(12_000), two: z.string().min(1).max(12_000) }),
  /** Three to five words to begin with, in the order of a good answer. */
  hint: z.object({ lang, node: short, task: z.string().max(1500), criteria: z.array(short).max(8) }),
} as const;
export type AiTask = keyof typeof requests;
export const answers = { map: mapAnswer, expand: expandAnswer, study: studyAnswer, review: reviewAnswer, translate: translateAnswer, questions: questionsAnswer, judge: judgeAnswer, compare: compareAnswer, hint: hintAnswer } as const;
