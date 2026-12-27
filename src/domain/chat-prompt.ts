import type { Proposal } from './tree.ts';
import type { Flaw } from './quality.ts';
import type { MapLang } from './types.ts';

const LANGUAGE: Record<string, string> = { az: 'Azerbaijani (Azərbaycan dili, correct literary Azerbaijani, never Turkish words)', en: 'English', tr: 'Turkish' };
const named = (l: MapLang) => (Object.hasOwn(LANGUAGE, l) ? LANGUAGE[l]! : l);

export const LANGUAGE_NAME = named;

export type Size = 'auto' | 'short' | 'expert';
/** How far a map goes. No number is ever asked for: a target number makes a model shorten a large subject and pad a small one. */
const SIZE: Record<Size, string> = {
  auto: `There is no target number and no upper limit. Count honestly what the subject consists of and write all of it. One tool such as Git may have 60 skills, a language such as Python 200 to 350, a profession such as "full stack developer" or "software engineer" 500 to 1000 or more, because it contains whole subjects. For a profession first name the subjects it consists of (a full stack JavaScript developer: HTML, CSS, JavaScript, TypeScript, React, Node.js, APIs, databases, testing, security, tools, deployment, architecture and so on): each of them is a main branch of its own with the 30 to 100 skills it really has. Never round to a pleasant number, never take an average, never leave something out to keep the map short.`,
  short: 'About 50 to 100 skills in total: 5-8 main branches, 2-3 layers. Only what really matters.',
  expert: `The maximum. Write everything a true expert in this subject knows, down to the smallest unit that can be studied separately: single concepts, rules, techniques, options, tools, patterns, typical mistakes, edge cases, internals, performance, safety, standards, and the rare specialised things courses never mention. 4 to 7 layers. For a wide subject or a profession 1000 skills and more are right. There is no upper limit; the only limits are that every line is real, correct and not a repetition. At least a third of the skills belong to the highest levels.`,
};

const FORMAT = (after: string) => `OUTPUT FORMAT (a program reads it, so follow it exactly)
One skill per line. Children stand two spaces deeper than their parent.
- #1 Title {level; hours; importance; after: Title | Title}
  > one sentence: what the learner can do once they know this skill
  + a learning goal that can be checked
  ! Practice task: what exactly to do => sign of success | sign of success
Meaning of the parts:
- #1: a running number over the whole map, one higher in every skill line, never starting again. It shows you and me how far you are.
- level: one number, the level where the skill begins, also for main branches. hours: an honest range of self-study hours for exactly this skill: 0.5-1 for a small fact, 10-20 for a hard craft. importance: core (practically everyone with this goal needs it), recommended, or optional (specialised).
- after: exact titles of skills with the same parent that must be learned first, separated by " | ". Write it wherever one skill builds on another, which is the case in nearly every group; leave it out where the order does not matter.
- The ">" line belongs to every skill. The "+" lines (2-4) and the "!" line (1-2) belong to every skill that has no children. They stand directly under their skill, before its children, two spaces deeper than the skill.
- Never write { } | => inside a title. No bold, no numbering, no comments, no empty promises such as "and so on".
Example:
${after}`;

const EXAMPLE = `@branch: Group of skills 3 | Another group 1
- #1 Main branch {1; 20-40; core}
  > One sentence about the branch.
  - #2 Group of skills {1; 8-14; core}
    > One sentence about the group.
    - #3 Skill {1; 2-4; core}
      > One sentence about the skill.
      + A goal that can be checked
      ! Task: what to do => first sign | second sign
    - #4 Next skill {2; 3-5; recommended; after: Skill}
      > One sentence about the next skill.
  - #5 Another group {2; 9-16; optional; after: Group of skills}
    > One sentence about the group.`;

const QUALITY = (l: MapLang) => `QUALITY
- Write every title and text in ${named(l)}. Keep established technical terms (React, HTML, legato, Present Perfect) as they are, but translate ordinary words: a title such as "Salary negotiation" or "Missing values" is not a technical term.
- Titles have 1 to 5 words, are concrete and unique among their siblings. No "Introduction to", no "Miscellaneous", no "Advanced topics".
- A skill deserves a line only if it can be studied separately and the learner can tell when they know it. No filler, never restate the parent, never split one small fact into steps.
- Put skills in the order in which they should be learned. Beginner material stays in low levels.
- Goals and tasks are specific to this skill: name the real object, tool, piece, formula, text or situation. "Practise more" is not a task. A person working alone must be able to do the task and judge the result by its signs of success.
- Be correct. If you are not sure that something exists or is still current, leave it out. If you can search the web, check versions, official syllabuses and documentation first.`;

const JUDGE = `JUDGEMENT, NOT A PATTERN
A map made by a formula is worthless, and it shows at once. Decide every value for every skill by itself:
- The level says when a learner really needs the skill, not where it stands in the list. Levels do not climb from the first line of a group to the last, and not from group to group. A whole group may have one level. Foundations are low wherever they stand: Big O, recursion or reading a query plan do not become expert skills because their branch comes late.
- Hours follow the skill, not the level. Two skills of the same level usually take different times.
- Importance follows the goal, not the level. A hard skill can be core, an easy one optional.
- Groups have the size they really have: one has 3 skills, another 9. Branches differ just as much.
- Each skill stands under the parent where an expert would look for it, and only once in the whole map.
- If the learner's time or a deadline is given, work out how many hours there are. The core skills together fit into that time; everything beyond is recommended or optional. Time never decides which skills exist: too little of it changes their importance and never removes a skill or a branch.`;

const WHOLE = `DELIVERY: EVERYTHING AT ONCE
Use your full power. The whole map comes in this one answer, from the first skill to the last, also when it has 1000, 2000 or more. There is no second message: nobody will ask you to go on.
- If you can create files (code tool, canvas, artifact), write a map of more than about 150 skills into one plain text file, skillexp.txt, in exactly the format above. Write it branch by branch, with as many steps as you need, one after another inside this answer, adding to the same file. The tool only saves lines that you have thought out and written in full, with their level, hours and importance. Never let a program put lines together from lists of titles or work out levels, hours or numbers of skills. At the end read the file once more as a critic: move what stands under the wrong parent, delete repetitions, correct levels that follow a pattern, add what is missing. Only then give the download link.
- If you cannot create files, write everything into one code block.
- Above 250 skills every skill gets only its own line, without the ">", "+" and "!" lines, so that the room goes to skills. With 250 or fewer, all lines described above are needed.
- Do not stop after a branch, do not ask whether to go on, do not offer the rest for later, do not give a sample, a summary or "the most important part". Every branch is finished only when it has the skills you planned, the last branches as carefully as the first. But content comes before numbers: never fill a branch up with skills that belong elsewhere. If it is truly complete with fewer, leave it so and correct @plan.
- Before every main branch write one line with its groups and how many skills each will get. They add up to the number of the branch in @plan:
@branch: Group A 14 | Group B 5 | Group C 23
  Then write these groups. Check with the running number: the number of the last skill in the file or block is the total of @plan.`;

/**
 * A request for a chat assistant such as ChatGPT. `parseOutline` and `readHead` understand what comes back.
 * The numbers in "@plan" make the model keep its word: without them it wrote a third of the skills. A large map goes into a file, because only there a model writes for as long as it needs.
 */
export function chatPrompt(r: { subject: string; goal: string; known: string; levels: string[]; lang: MapLang; size?: Size; time?: string }): string {
  return `You are a team of three: an experienced teacher of this subject, a practitioner who uses it every day, and a curriculum designer. Together you make the most complete and most useful skill map for one person who studies alone.

THE LEARNER
Subject: ${r.subject}${r.goal ? `\nGoal: ${r.goal}` : ''}${r.known ? `\nAlready known (include it anyway, they will tick it off): ${r.known}` : ''}${r.time ? `\nTime: ${r.time}` : ''}
Levels, lowest first: ${r.levels.length ? r.levels.map((l, i) => `${i + 1} = ${l}`).join(', ') : 'choose the 3 to 6 levels that experts in this subject really use'}
If I attach files, build the map from their topics, cover all of them, keep their terminology and leave out administrative information.

HOW TO WORK (think it through silently, show only the result)
1. Recall how the best courses, textbooks, official syllabuses and exams divide this subject, and what practitioners need that courses forget.
2. Choose main branches that do not overlap and together cover the whole subject${r.goal ? ' as far as the goal needs it' : ''}, from the first day to the highest level.
3. Divide every branch into the skills it really consists of, and those again, until dividing further would be artificial.
4. Go through the draft as a critic: what is missing between two skills, what appears twice, which level or order is wrong, which branch is much thinner than the others? Repair it.
5. Only then write the answer.

SIZE
${SIZE[r.size ?? 'auto']} The subject decides: a small one must not be inflated.${r.size === 'short' ? '' : '\nA flat list is a mistake. No skill has more than 9 skills directly below it: put related ones under a common skill that a learner would recognise, so that most branches are at least 3 layers deep: main branch, groups of skills, skills, and parts of a skill where it is large. Groups count as skills and must be real units of the subject.'}

${QUALITY(r.lang)}

${JUDGE}

${FORMAT(EXAMPLE)}

Before the first skill write these lines in the code block:
@title: short name of the map
@levels: ${r.levels.length ? r.levels.join(' | ') : 'lowest level | next level | highest level'}
@plan: all main branches of the whole map, each with the number of skills you will write in it, and the total, such as Branch A 74 | Branch B 118 | total 192. Keep the word "total" in English. The total must match SIZE. Count before you write this line: list for yourself the groups of every branch and the skills of every group, and add them up. Round equal numbers such as 50 | 50 | 50 are a sign that you guessed. For a profession, a total below 500 or fewer than 10 main branches means that whole subjects are missing or hidden under a vague name such as "Frontend" or "Basics": give each of them its own main branch and count again.

${WHOLE}`;
}

const size = (p: Proposal): number => 1 + (p.children ?? []).reduce((s, c) => s + size(c), 0);

/** Finds what an existing map still lacks. The answer repeats the lines it hangs new skills on, and `graft` joins them. */
export function deepenPrompt(r: { map: string; goal: string; levels: string[]; lang: MapLang; outline: string; count: number }): string {
  return `You are a team of three: an experienced teacher of this subject, a practitioner who has used it every day for many years, and a curriculum designer. A skill map of ${r.count} skills exists already. Take it to true expert level: find everything that is missing.

THE MAP
Name: ${r.map}${r.goal ? `\nGoal: ${r.goal}` : ''}
Levels, lowest first: ${r.levels.map((l, i) => `${i + 1} = ${l}`).join(', ')}
Its skills (the number is the level):
${r.outline}

HOW TO WORK (think it through silently, show only the result)
1. Go through every branch and ask: which concepts, rules, techniques, tools, patterns, typical mistakes, edge cases and internals does an expert know here that the map does not have? Which skills are named but hide many separate things?
2. Ask which whole branches are missing.
3. Repair gaps, repetitions and wrong levels in your draft, then write it.

SIZE
${SIZE.expert} The count is about the skills you add. Do not write skills that are there already, except as the lines that new skills hang on.

${QUALITY(r.lang)}

${JUDGE}

${FORMAT(EXAMPLE)}
When you add parts to a skill that exists, write its line and the lines of its parents again with exactly the same titles, and put the new skills below. Start at the left edge with a main branch. Do not write "${r.map}" itself.

Before the first skill write this line in the code block:
@plan: every main branch with the number of new skills you will write in it, and the total, such as Branch A 24 | Branch B 18 | total 42. Keep the word "total" in English.

${WHOLE}`;
}

/** The same for one skill of a map that already exists. */
export function branchPrompt(r: { map: string; goal: string; path: string[]; node: string; level: number; levels: string[]; siblings: string[]; existing: string[]; elsewhere: string[]; lang: MapLang }): string {
  const list = (title: string, items: string[]) => (items.length ? `\n${title}: ${items.join('; ')}` : '');
  return `You are an experienced teacher and practitioner of this subject and a curriculum designer. Open one skill of an existing skill map into everything it really consists of, for one person who studies alone.

THE SKILL
Map: ${r.map}${r.goal ? `\nGoal: ${r.goal}` : ''}
Position: ${r.path.join(' > ')}
Skill to open: ${r.node}
Levels, lowest first: ${r.levels.map((l, i) => `${i + 1} = ${l}`).join(', ')}. This skill is at level ${r.level + 1}.${list('Its neighbours cover their own ground, do not repeat them', r.siblings)}${list('Already present under this skill, do not repeat', r.existing)}${list('Taught elsewhere in the map, leave out unless the word means something different here', r.elsewhere)}

HOW TO WORK (think it through silently, show only the result)
1. List every concept, technique, rule, tool, typical task and typical mistake that belongs to this skill, from a beginner's first step to what an expert knows.
2. Group them into 5-15 skills directly below it, and divide those again into 1-3 more layers wherever the parts can be studied separately.
3. Check the draft as a critic: gaps, repetitions, wrong order, wrong level. Repair it, then write.

${QUALITY(r.lang)}

${JUDGE}

${FORMAT(EXAMPLE)}

Start at the left edge with the first skill below "${r.node}". Do not write "${r.node}" itself.

${WHOLE}`;
}

/** The hours a learner has, in the words of a prompt. */
export const timeText = (weekly: number | undefined, due: string | undefined, hours: number | undefined): string =>
  [weekly ? `${weekly} hours a week` : '', due ? `until ${due}` : '', hours ? `about ${hours} hours in total` : ''].filter(Boolean).join(', ');

/** Sends a map back to the chat that wrote it, with what a program measured in it. */
export function repairPrompt(r: { subject: string; goal: string; time: string; lang: MapLang; flaws: Flaw[]; count: number }): string {
  const say = (f: Flaw): string => f.kind === 'pattern' ? 'Levels and hours were filled in by a pattern: they climb from the first line of a group to the last, or every skill of a level has the same hours. They say nothing about the skills. Decide them again, one by one.'
    : f.kind === 'order' ? `Only ${f.n} of ${f.all} skills say what must be learned before them. Add "after" wherever one skill builds on another.`
    : f.kind === 'time' ? `The core skills alone take ${f.a}-${f.b} hours, but there are only ${f.n}. Correct hours that are too high, and mark as core only what the goal cannot do without.`
    : `${f.n} titles appear more than once: ${f.names.join('; ')}. Keep each where an expert would look for it. If two really mean different things, give them different titles.`;
  return `The skill map you wrote in this chat was measured by a program. If you do not see the map here, I attach it as a file. It has ${r.count} skills and these faults:
${r.flaws.map((f, i) => `${i + 1}. ${say(f)}`).join('\n')}
${r.flaws.length + 1}. A program cannot see this one, so look yourself: which skills stand in a branch where they do not belong? Move them.

Subject: ${r.subject}${r.goal ? `\nGoal: ${r.goal}` : ''}${r.time ? `\nTime: ${r.time}` : ''}

Write the whole map again, repaired. Keep every skill that is right, with its title. Do not make the map smaller to be done sooner, and do not describe what you changed.

${QUALITY(r.lang)}

${JUDGE}

${FORMAT(EXAMPLE)}

Before the first skill write the lines @title, @levels and @plan as in the first map, with corrected numbers.

${WHOLE}`;
}

const JSON_ONLY = 'Put this JSON object into one code block. If this chat can also explain, leave the explanation out.';
/** Goals and tasks for one skill, in the same shape the AI of the site answers in. */
export const studyPrompt = (r: { path: string[]; node: string; level: string; children: string[]; lang: MapLang }) => `Help me study one skill on my own. Do not teach it; say what to aim for and how to check it.

Skill: ${r.node}
Where it stands: ${r.path.join(' > ')}
${r.level ? `Level: ${r.level}\n` : ''}${r.children.length ? `Its parts: ${r.children.join(', ')}\n` : ''}Language of every text: ${LANGUAGE_NAME(r.lang)}. Keep established technical terms.

- "summary": two sentences, what I can do once I know it.
- "objectives": 3 to 6 abilities that can be observed, each starting with a verb. Nothing vague such as "understand".
- "practices": 3 tasks from easy to demanding, each 15 to 60 minutes with a clear result, and 2 to 4 checks I can tick off by myself.

${JSON_ONLY}
{"summary":"…","objectives":["…"],"practices":[{"title":"…","detail":"…","criteria":["…"]}]}`;

/** A practice answer judged in a chat. The verdict is read there, so it is plain text. */
export const reviewPrompt = (r: { map: string; node: string; task: string; criteria: string[]; answer: string; lang: MapLang }) => `You are a demanding but fair teacher. Check my answer to a practice task.

Subject: ${r.map}
Skill: ${r.node}
Task: ${r.task}
What counts:
${r.criteria.map((c) => `- ${c}`).join('\n')}

My answer:
"""
${r.answer}
"""

Answer in ${LANGUAGE_NAME(r.lang)}. Mark it like a strict and fair exam: do not flatter me, and take no point away without naming the reason.
1. A score from 0 to 100. Start from 100 and take away exact points for each weakness, such as 3, 7 or 11, without rounding: correctness up to 40, completeness up to 25, reasoning up to 20, exact terms and signs up to 15.
2. A list of the points I lost: how many, for what, and the correct version. Small details count too.
3. What is right.
4. One short question that shows whether I have understood the correction. Wait for my answer to it.`;

/** All texts of a map, numbered, one per line. The numbers bring each translation back to its text. */
export const translatePrompt = (r: { subject: string; from: MapLang; to: MapLang; texts: string[] }) => `Translate the short texts of a skill map from ${LANGUAGE_NAME(r.from)} into ${LANGUAGE_NAME(r.to)}.

Subject: ${r.subject}
- Use the words a teacher of this subject would use. Keep technical terms (React, HTML, legato, Present Perfect), names, code and symbols as they are. Keep titles as short as they are.
- Return all ${r.texts.length} lines with their numbers, one text per line, nothing left out and nothing added.
- ${r.texts.length > 120 ? 'This is long: write all lines into one text file named skillexp-translation.txt and give me the file. If you cannot make files, use one code block.' : 'Use one code block.'}

${r.texts.map((x, i) => `${i + 1}. ${x.replace(/\s+/g, ' ')}`).join('\n')}`;

/** Reads "12. text" lines back. What the chat left out stays in the old language. */
export function readTranslation(answer: string, texts: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of answer.split('\n')) {
    const m = /^\s*(\d+)[.)]\s+(.+?)\s*$/.exec(line), text = m && texts[Number(m[1]) - 1];
    if (text && !out.has(text)) out.set(text, m[2]!.slice(0, 1000));
  }
  return out;
}
