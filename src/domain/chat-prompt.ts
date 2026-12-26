import type { Lang } from './types.ts';

const LANGUAGE: Record<Lang, string> = { az: 'Azerbaijani (Azərbaycan dili, not Turkish)', en: 'English', tr: 'Turkish' };

/** A request for any chat assistant whose answer `parseOutline` can read, for people without an API key. */
export function chatPrompt(r: { subject: string; goal: string; known: string; levels: string[]; lang: Lang }): string {
  return `Make a skill map for someone who studies on their own.
Subject: ${r.subject}${r.goal ? `\nGoal: ${r.goal}` : ''}${r.known ? `\nAlready known (include it anyway): ${r.known}` : ''}
Levels: ${r.levels.map((l, i) => `${i + 1} = ${l}`).join(', ')}

If I attach course files, build the map from their topics and leave out administrative information.
- Write the titles in ${LANGUAGE[r.lang]}. Keep established technical terms as they are.
- 5 to 9 main branches. Divide each into the skills it really consists of, 2 to 4 layers deep. No filler, no repetition.
- A skill deserves a line only if it can be studied separately. Titles have 1 to 5 words, no numbering.
- Put skills in the order they should be learned.

Answer with one code block and nothing else. One skill per line, starting with "- ", two more spaces for each layer.
End every line with {level; hours}, the level number and an honest range of study hours. Example:
- Main branch {1; 10-20}
  - Skill {1; 2-4}
    - Part of the skill {2; 1-2}`;
}
