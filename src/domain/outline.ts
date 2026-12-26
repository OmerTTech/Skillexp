import { LEVEL_SETS, type Proposal } from './tree.ts';

/**
 * Finds the topic structure of a syllabus or a pasted list without any AI. It reads the numbering,
 * week and unit headings, bullets and indentation that are already there, and invents nothing.
 */
const UNIT = /^(?:(?:week|unit|chapter|module|lecture|topic|part|lesson|hafta|ünite|bölüm|konu|ders|modül|həftə|fəsil|mövzu|mühazirə|modul|dərs|bölmə)\s*(?:no\.?\s*)?[\dIVX]+|(?:\d+|[IVX]+)\s*\.?\s*(?:hafta|həftə|ünite|bölüm|fəsil|mövzu|ders|dərs|modül|modul|mühazirə))\s*[:.)\-–—]*\s*/iu;
const NUMBERED = /^(\d{1,2}(?:\.\d{1,2}){0,4})[.)]?\s+(?=\p{L})/u;
const BULLET = /^[-*•▪●○‣◦–—]\s+/u;
/** Administrative lines every syllabus has and nobody needs to learn. */
const NOISE = /(?:office hours|attendance|grading|grade|midterm|final exam|e-?mail|@|https?:|instructor|credits?\b|devam zorunluluğu|yoklama|değerlendirme|sınav tarihi|öğretim üyesi|kredi|davamiyyət|qiymətləndirmə|imtahan tarixi|müəllim|kredit|page \d|sayfa \d|səhifə \d|\b20\d\d\b|%\s?\d|\d\s?%)/iu;

/** What `chatPrompt` asks an assistant to add to each line: {level; hours}. */
const MARK = /\s*\{\s*(\d{1,2}|\p{L}[^;{}]*?)\s*(?:[;,]\s*(\d+(?:[.,]\d+)?)\s*(?:[-–—]\s*(\d+(?:[.,]\d+)?))?[^}]*)?\}\s*[.;,]?$/u;
const decimal = (s: string | undefined) => Number(s?.replace(',', '.'));
/** Assistants sometimes write the name of a level instead of its number. */
const levelOf = (s: string) => Number(s) ? Number(s) - 1 : Math.max(0, LEVEL_SETS.general.findIndex((l) => (typeof l === 'string' ? [l] : Object.values(l)).some((x) => x.toLowerCase() === s.toLowerCase())));

interface Item { depth: number; title: string; level?: number; hours?: [number, number] }

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/[.…]{3,}\s*\d*$/u, '').replace(/[;,.:]+$/u, '').trim();

export function parseOutline(text: string): Proposal[] {
  // Copied answers carry code fences and non-breaking spaces.
  const source = text.replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/^\s*```.*$/gm, '');
  const items: Item[] = [];
  let unit = false;
  let numbered = -1, marked = false;
  for (const raw of source.split('\n')) {
    const indent = Math.floor((raw.match(/^[ \t]*/)![0].replace(/\t/g, '  ').length) / 2);
    const full = raw.trim(), mark = full.match(MARK);
    if (mark) {
      const title = clean(full.slice(0, mark.index).replace(BULLET, '').replace(NUMBERED, '').replace(/\*\*/g, '')), a = decimal(mark[2]), b = decimal(mark[3] ?? mark[2]);
      if (title && title.length <= 160) items.push({ depth: indent, title, level: Math.max(0, levelOf(mark[1]!)), ...(b > 0 ? { hours: [Math.min(a, b), Math.max(a, b)] } : {}) });
      marked = true;
      continue;
    }
    const line = full;
    // An answer with marks is complete in itself; what stands around it is the assistant talking.
    if (marked || line.length < 2 || NOISE.test(line)) continue;
    const head = line.match(UNIT);
    if (head) {
      const title = clean(line.slice(head[0].length)) || clean(line);
      if (title.length <= 160) items.push({ depth: 0, title });
      unit = true; numbered = -1;
      continue;
    }
    const num = line.match(NUMBERED);
    if (num) {
      numbered = num[1]!.split('.').length - 1 + (unit ? 1 : 0);
      const title = clean(line.slice(num[0].length));
      if (title.length <= 160) items.push({ depth: numbered, title });
      continue;
    }
    if (BULLET.test(line)) {
      const title = clean(line.replace(BULLET, ''));
      const base = numbered >= 0 ? numbered + 1 : unit ? 1 : 0;
      if (title.length <= 160) items.push({ depth: base + indent, title });
    }
  }
  if (marked) items.splice(0, items.length, ...items.filter((i) => i.level !== undefined));
  // A plain list: one topic per line, indentation is depth. A few numbers in it ("90 questions") do not make it a numbered one.
  const lines = source.split('\n').filter((l) => l.trim());
  const plain = lines.length > 5 && items.length < lines.length * 0.3 && lines.filter((l) => /^(?: {2}|\t)/.test(l)).length > lines.length * 0.3 && lines.every((l) => l.trim().length <= 90);
  if (!marked && (items.length < 2 || plain)) {
    items.length = 0;
    if (lines.length < 2 || lines.some((l) => l.trim().length > 90)) return [];
    for (const l of lines) items.push({ depth: Math.floor(l.match(/^[ \t]*/)![0].replace(/\t/g, '  ').length / 2), title: clean(l) });
  }

  const root: Proposal = { title: '', children: [] };
  const stack: { depth: number; node: Proposal }[] = [{ depth: -1, node: root }];
  for (const item of items.slice(0, 600)) {
    // "Arrays, linked lists; stacks" after a week heading names several topics.
    const parts = (item.level === undefined ? item.title.split(/\s*[;•]\s*/) : [item.title]).map(clean).filter(Boolean);
    // A title can be a single letter, such as C, R or π.
    if (!parts.length) continue;
    while (stack.at(-1)!.depth >= item.depth) stack.pop();
    const node: Proposal = { title: parts[0]!.slice(0, 90), children: [], ...(item.level === undefined ? {} : { level: item.level }), ...(item.hours ? { hours: item.hours } : {}) };
    if (parts.length > 1) node.children = parts.map((title) => ({ title: title.slice(0, 90) }));
    if (parts.length > 1 && parts[0]) node.title = parts.join(', ').slice(0, 80);
    stack.at(-1)!.node.children!.push(node);
    stack.push({ depth: item.depth, node });
  }
  return root.children!;
}
