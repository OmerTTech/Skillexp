import type { Proposal } from './tree.ts';
import type { MapLang } from './types.ts';

const LANGUAGE: Record<string, string> = { az: 'Azerbaijani (Azərbaycan dili, correct literary Azerbaijani, never Turkish words)', en: 'English', tr: 'Turkish' };
const named = (l: MapLang) => (Object.hasOwn(LANGUAGE, l) ? LANGUAGE[l]! : l);

export type Size = 'auto' | 'short' | 'expert';
/** How far a map goes. No number is ever asked for: a target number makes a model shorten a large subject and pad a small one. */
const SIZE: Record<Size, string> = {
  auto: `There is no target number and no upper limit. Count honestly what the subject consists of and write all of it. One tool such as Git may have 60 skills, a language such as Python 200 to 350, a profession such as "full stack developer" or "software engineer" 500 to 1000 or more, because it contains whole subjects. For a profession first name the subjects it consists of (a full stack JavaScript developer: HTML, CSS, JavaScript, TypeScript, React, Node.js, APIs, databases, testing, security, tools, deployment, architecture and so on): each of them is a main branch of its own with the 30 to 100 skills it really has. Never round to a pleasant number, never take an average, never leave something out to keep the map short.`,
  short: 'About 50 to 100 skills in total: 5-8 main branches, 2-3 layers. Only what really matters.',
  expert: `The maximum. Write everything a true expert in this subject knows, down to the smallest unit that can be studied separately: single concepts, rules, techniques, options, tools, patterns, typical mistakes, edge cases, internals, performance, safety, standards, and the rare specialised things courses never mention. 4 to 7 layers. For a wide subject or a profession 1000 skills and more are right. There is no upper limit; the only limits are that every line is real, correct and not a repetition. At least a third of the skills belong to the highest levels.`,
};

const FORMAT = (after: string) => `OUTPUT FORMAT (a program reads it, so follow it exactly)
Write everything inside one code block per message. One skill per line. Children stand two spaces deeper than their parent.
- Title {level; hours; importance; after: Title | Title}
  > one sentence: what the learner can do once they know this skill
  + a learning goal that can be checked
  ! Practice task: what exactly to do => sign of success | sign of success
Meaning of the parts:
- level: one number, the level where the skill begins, also for main branches. hours: an honest range of self-study hours, such as 2-4. importance: core (practically everyone with this goal needs it), recommended, or optional (specialised).
- after: only when order matters. Exact titles of skills with the same parent that must be learned first, separated by " | ". Otherwise leave the part out.
- The ">" line belongs to every skill. The "+" lines (2-4) and the "!" line (1-2) belong to every skill that has no children. They stand directly under their skill, before its children, two spaces deeper than the skill.
- Never write { } | => inside a title. No bold, no numbering, no comments, no empty promises such as "and so on".
Example:
${after}`;

const EXAMPLE = `- Main branch {1; 20-40; core}
  > One sentence about the branch.
  - Group of skills {1; 8-14; core}
    > One sentence about the group.
    - Skill {1; 2-4; core}
      > One sentence about the skill.
      + A goal that can be checked
      ! Task: what to do => first sign | second sign
    - Next skill {2; 3-5; recommended; after: Skill}
      > One sentence about the next skill.
  - Another group {2; 9-16; optional; after: Group of skills}
    > One sentence about the group.`;

const QUALITY = (l: MapLang) => `QUALITY
- Write every title and text in ${named(l)}. Keep established technical terms (React, HTML, legato, Present Perfect) as they are.
- Titles have 1 to 5 words, are concrete and unique among their siblings. No "Introduction to", no "Miscellaneous", no "Advanced topics".
- A skill deserves a line only if it can be studied separately and the learner can tell when they know it. No filler, never restate the parent, never split one small fact into steps.
- Put skills in the order in which they should be learned. Beginner material stays in low levels.
- Goals and tasks are specific to this skill: name the real object, tool, piece, formula, text or situation. "Practise more" is not a task. A person working alone must be able to do the task and judge the result by its signs of success.
- Be correct. If you are not sure that something exists or is still current, leave it out. If you can search the web, check versions, official syllabuses and documentation first.`;

const LONG = (plan: boolean) => `LENGTH
${plan ? 'If the total in @plan is above 250, write compactly: every skill gets only its own line, without the ">", "+" and "!" lines, so that a message holds 150 to 250 skills. The learner asks for goals and tasks later, skill by skill. With 250 or fewer, every line described above is needed.\n' : ''}Never shorten, summarise or skip branches to save space, and never finish early to be polite. The learner prefers ten long messages to one thin map. ${plan ? 'Each message holds only one or two main branches, but these completely, with all their planned skills. Then' : 'If the answer does not fit into one message,'} stop after a complete line, close the code block and write only: CONTINUE${plan ? ' 48/210 (skills written so far / total of @plan)' : ''}
When I write "continue", go on in a new code block with the very next line. Repeat the line of the parent skills you are inside of, with the same indentation, so that every block can be read alone. Do not repeat finished skills.${plan ? ' The numbers in @plan are a promise: do not leave a branch before it has its planned skills. DONE is allowed only when the count has reached the total.' : ''} Only when everything is written, write: DONE`;

/**
 * A request for a chat assistant such as ChatGPT. `parseOutline` and `readHead` understand what comes back.
 * The numbers in "@plan" make the model keep its word: without them it wrote a third of the skills.
 */
export function chatPrompt(r: { subject: string; goal: string; known: string; levels: string[]; lang: MapLang; size?: Size }): string {
  return `You are a team of three: an experienced teacher of this subject, a practitioner who uses it every day, and a curriculum designer. Together you make the most complete and most useful skill map for one person who studies alone.

THE LEARNER
Subject: ${r.subject}${r.goal ? `\nGoal: ${r.goal}` : ''}${r.known ? `\nAlready known (include it anyway, they will tick it off): ${r.known}` : ''}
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

${FORMAT(EXAMPLE)}

Before the first skill write these lines in the code block:
@title: short name of the map
@levels: ${r.levels.length ? r.levels.join(' | ') : 'lowest level | next level | highest level'}
@plan: all main branches of the whole map, also those of later messages, each with the number of skills you will write in it, and the total, such as Branch A 24 | Branch B 18 | total 42. Keep the word "total" in English. The total must match SIZE.

${LONG(true)}`;
}

const size = (p: Proposal): number => 1 + (p.children ?? []).reduce((s, c) => s + size(c), 0);
/**
 * What is still missing of the plan, as the next message to the chat. A plain "continue" is not enough: a model that
 * believes it is done answers "DONE" again and again, but it goes on when it reads which branch is short of what.
 */
export function morePrompt(list: Proposal[], plan: { title: string; n: number }[] | undefined): string | undefined {
  if (!list.length || !plan) return undefined;
  const find = (title: string) => list.find((p) => String(p.title).toLowerCase() === title.toLowerCase());
  const thin = plan.map((b) => { const p = find(b.title); return { ...b, has: p ? size(p) : 0, names: p?.children?.map((c) => String(c.title)) ?? [] }; }).filter((b) => b.has < b.n * 0.8);
  if (!thin.length) return undefined;
  const now = thin.slice(0, 2);
  return `The map is not finished yet. These main branches still have fewer skills than you planned: ${thin.map((b) => `${b.title} (${b.has} of ${b.n})`).join(', ')}.

Now write what is missing in ${now.map((b) => `"${b.title}": about ${b.n - b.has} more skills`).join(', and in ')}. Divide the skills that are already there into their real parts, and add the ones that are missing. Go deep, no filler.
${now.filter((b) => b.names.length).map((b) => `Already in "${b.title}": ${b.names.join('; ')}`).join('\n')}

Use exactly the same format, language and quality as before, in one code block. Begin with the line of the main branch. When you add parts to a skill that exists, repeat its line with the same title and put the new parts below it. Every new skill gets the same kinds of lines as the skills before.`;
}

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

${FORMAT(EXAMPLE)}
When you add parts to a skill that exists, write its line and the lines of its parents again with exactly the same titles, and put the new skills below. Start at the left edge with a main branch. Do not write "${r.map}" itself.

Before the first skill write this line in the code block:
@plan: every main branch with the number of new skills you will write in it, and the total, such as Branch A 24 | Branch B 18 | total 42. Keep the word "total" in English.

${LONG(true)}`;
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

${FORMAT(EXAMPLE)}

Start at the left edge with the first skill below "${r.node}". Do not write "${r.node}" itself.

${LONG(false)}`;
}
