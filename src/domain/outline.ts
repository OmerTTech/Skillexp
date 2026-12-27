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

/** What `chatPrompt` asks an assistant to add to each line: {level; hours; importance; after: A | B}. */
const MARK = /\s*\{\s*(?:level\s*)?(\d{1,2}(?=\s*(?:[-–—]\s*\d{1,2}\s*)?[;,}])|\p{L}[^;{}]*?)(?:\s*[-–—]\s*\d{1,2})?\s*(?:[;,]\s*(\d+(?:[.,]\d+)?)\s*(?:[-–—]\s*(\d+(?:[.,]\d+)?))?([^}]*))?\}\s*[.;,]?$/u;
const decimal = (s: string | undefined) => Number(s?.replace(',', '.'));
/** Assistants sometimes write the name of a level instead of its number. */
const levelOf = (s: string) => Number(s) ? Number(s) - 1 : Math.max(0, LEVEL_SETS.general.findIndex((l) => (typeof l === 'string' ? [l] : Object.values(l)).some((x) => x.toLowerCase() === s.toLowerCase())));

interface Item extends Pick<Proposal, 'hours' | 'tier' | 'after' | 'summary' | 'objectives' | 'practices'> { depth: number; title: string; level?: number }
const cut = (s: string, max: number) => clean(s.replace(/\*\*|`/g, '')).slice(0, max);
/** The lines under a skill: > what it is for, + a goal, ! a task => signs of success. */
function detail(item: Item, line: string) {
  const text = line.slice(1).trim();
  if (!text) return;
  if (line[0] === '>') item.summary ??= cut(text, 320);
  else if (line[0] === '+') { if ((item.objectives ??= []).length < 6) item.objectives.push(cut(text, 200)); }
  else {
    const [task = '', signs = ''] = text.split(/\s*(?:=>|⇒|→)\s*/), colon = task.search(/:\s/), title = cut(colon > 0 ? task.slice(0, colon) : task, 90);
    if (title && (item.practices ??= []).length < 4) item.practices.push({ title, detail: cut(colon > 0 ? task.slice(colon + 1) : task, 500), criteria: signs.split('|').map((x) => cut(x, 160)).filter(Boolean).slice(0, 5) });
  }
}

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/[.…]{3,}\s*\d*$/u, '').replace(/[;,.:]+$/u, '').trim();

/** Importance and order, written after the hours. */
function extras(tail: string): Pick<Proposal, 'tier' | 'after'> {
  const tier = tail.match(/\b(core|recommended|optional)\b/i)?.[1]!.toLowerCase() as Proposal['tier'], after = tail.match(/after\s*:\s*([^;]+)/i)?.[1]!.split('|').map(clean).filter(Boolean).slice(0, 8);
  return { ...(tier ? { tier } : {}), ...(after?.length ? { after } : {}) };
}

/** What an answer says about the map as a whole. */
export function readHead(text: string): { title?: string; levels?: string[]; plan?: { title: string; n: number }[] } {
  const parts = (text.match(/^\s*@plan:\s*(.+)$/m)?.[1]!.split('|') ?? []).flatMap((x) => { const m = x.match(/^\s*(.+?)[\s:=]*\(?(\d{1,4})\D*$/); return m ? [{ title: cut(m[1]!, 90), n: Number(m[2]) }] : []; });
  // The last number is the sum, whatever language its name is in.
  const last = parts.at(-1), plan = last && (/^total/i.test(last.title) || (parts.length > 2 && last.n === parts.slice(0, -1).reduce((x, b) => x + b.n, 0))) ? parts.slice(0, -1) : parts;
  const title = text.match(/^\s*@title:\s*(.+)$/m)?.[1], levels = text.match(/^\s*@levels:\s*(.+)$/m)?.[1]!.split('|').map((l) => cut(l.replace(/^\s*\d+\s*=\s*/, ''), 24)).filter(Boolean);
  return { ...(title && cut(title, 90) ? { title: cut(title, 90) } : {}), ...(levels && levels.length > 1 ? { levels: [...new Set(levels)].slice(0, 10) } : {}), ...(plan.length ? { plan } : {}) };
}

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
      const title = clean(full.slice(0, mark.index).replace(BULLET, '').replace(/^#\d+[.):]?\s+/, '').replace(NUMBERED, '').replace(/\*\*/g, '')), a = decimal(mark[2]), b = decimal(mark[3] ?? mark[2]);
      if (title && title.length <= 160) items.push({ depth: indent, title, level: Math.max(0, levelOf(mark[1]!)), ...(b > 0 ? { hours: [Math.min(a, b), Math.max(a, b)] } : {}), ...extras(mark[4] ?? '') });
      marked = true;
      continue;
    }
    const line = full;
    if (marked && /^[>+!]/.test(line)) { detail(items.at(-1)!, line); continue; }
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
  for (const item of items) {
    // "Arrays, linked lists; stacks" after a week heading names several topics.
    const parts = (item.level === undefined ? item.title.split(/\s*[;•]\s*/) : [item.title]).map(clean).filter(Boolean);
    // A title can be a single letter, such as C, R or π.
    if (!parts.length) continue;
    while (stack.at(-1)!.depth >= item.depth) stack.pop();
    const { depth: _depth, title: _title, ...rest } = item, over = stack.at(-1)!.node.children!, name = parts[0]!.slice(0, 90);
    // A long answer comes in several blocks, and each repeats the parents it continues.
    const known = marked && over.find((n) => String(n.title).toLowerCase() === name.toLowerCase());
    if (known) { for (const [k, v] of Object.entries(rest)) (known as unknown as Record<string, unknown>)[k] ??= v; stack.push({ depth: item.depth, node: known }); continue; }
    const node: Proposal = { title: name, children: [], ...rest };
    if (parts.length > 1) node.children = parts.map((title) => ({ title: title.slice(0, 90) }));
    if (parts.length > 1 && parts[0]) node.title = parts.join(', ').slice(0, 80);
    over.push(node);
    stack.push({ depth: item.depth, node });
  }
  return root.children!;
}
