import type { AiTask } from '../domain/ai-schema.ts';

/** The answer shapes for providers that can enforce them. Strict mode wants every field required and nothing extra. */
export type JsonSchema = Record<string, unknown>;
const text = { type: 'string' }, texts = { type: 'array', items: text };
const obj = (properties: Record<string, unknown>): JsonSchema => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const skill = {
  title: text, summary: text, tier: { type: 'string', enum: ['core', 'recommended', 'optional'] }, level: { type: 'integer' },
  hours: { type: 'array', items: { type: 'number' } }, after: texts, leaf: { type: 'boolean' },
};
export const schemas: Record<AiTask, JsonSchema> = {
  map: obj({
    title: text, domain: { type: 'string', enum: ['web', 'code', 'language', 'music', 'art', 'general'] }, levels: texts,
    nodes: { type: 'array', items: obj({ ...skill, children: { type: 'array', items: obj(skill) } }) },
  }),
  expand: obj({ nodes: { type: 'array', items: obj(skill) } }),
  study: obj({ summary: text, objectives: texts, practices: { type: 'array', items: obj({ title: text, detail: text, criteria: texts }) } }),
  translate: obj({ texts: { type: 'array', items: obj({ n: { type: 'integer' }, text }) } }),
  questions: obj({ questions: { type: 'array', items: obj({ skill: { type: 'integer' }, question: text }) } }),
  judge: obj({ summary: text, results: { type: 'array', items: obj({ n: { type: 'integer' }, verdict: { type: 'string', enum: ['strong', 'ok', 'weak'] }, feedback: text }) } }),
  review: obj({ losses: { type: 'array', items: obj({ part: { type: 'string', enum: ['right', 'full', 'why', 'exact'] }, points: { type: 'integer' }, what: text }) }, total: { type: 'integer' }, feedback: text }),
  compare: obj({ reason: text, winner: { type: 'integer', enum: [1, 2] } }),
  hint: obj({ words: texts }),
};
