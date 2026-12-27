import { LANGUAGE_NAME } from './chat-prompt.ts';
import { normalize } from './tree.ts';
import type { MapLang, MapProgress, SkillMap, SkillNode, Text } from './types.ts';

const MOST = 40;
/** What a person can be asked about: finished skills, those with the least behind them first. */
export function askable(map: SkillMap, progress: MapProgress): SkillNode[] {
  const p = (n: SkillNode) => progress[n.id]!, sure = (n: SkillNode) => p(n).reviews * 2 + (p(n).practicedAt ? 1 : 0), tier = { core: 0, recommended: 1, optional: 2 };
  return Object.values(map.nodes).filter((n) => n.id !== map.rootId && progress[n.id]?.completedAt).sort((a, b) => sure(a) - sure(b) || tier[a.tier] - tier[b.tier] || a.level - b.level || a.order - b.order).slice(0, MOST);
}

/** A real conversation, one question at a time. Only its last message comes back to the site. */
export function interviewPrompt(r: { map: string; goal: string; lang: MapLang; skills: string[] }): string {
  return `You are an experienced interviewer and examiner for this subject. Interview me, one question at a time.

Subject: ${r.map}${r.goal ? `\nMy goal: ${r.goal}` : ''}
Language of the interview: ${LANGUAGE_NAME(r.lang)}. Keep established technical terms.
Skills I say I have finished:
${r.skills.map((s) => `- ${s}`).join('\n')}

HOW TO DO IT
- Choose the ${Math.min(10, Math.max(3, r.skills.length))} skills from this list that matter most for my goal, or for the subject if I named none. Ask about nothing outside the list.
- Ask one question, wait for my answer, then say in one or two sentences what was right and what was missing, and ask the next one. Never write my answers for me.
- Ask what a real interviewer asks: explain it, compare, find the mistake, what would you do if. No definitions to recite, no yes-or-no questions.
- If an answer is vague, ask one follow-up question before you judge it.
- Be honest. A friendly wrong judgement costs me the real interview.

AT THE END, or when I write "stop"
Tell me in three sentences how it went. Then write one code block with a line for every skill you asked about, its title exactly as in the list above, and one of the three words in English:
- Title of the skill {strong}
- Title of another skill {ok}
- Title of a third skill {weak}
"weak" means I should learn it again before a real interview. Leave out skills you did not ask about.

Start now with the first question. Below that first question only, add one short line saying that I can write "stop" at any time to get the result, and that this result goes back into Skillexp.`;
}

const WORDS: Record<string, keyof Verdict | undefined> = { strong: 'strong', ok: 'ok', weak: 'weak', güclü: 'strong', güçlü: 'strong', orta: 'ok', zəif: 'weak', zayıf: 'weak' };
export interface Verdict { strong: string[]; ok: string[]; weak: string[] }
/** Finds the judged skills by their titles, in whatever language of the map the conversation was held. */
export function readInterview(text: string, nodes: SkillNode[]): Verdict {
  const names = new Map<string, string>(), all = (x: Text) => (typeof x === 'string' ? [x] : Object.values(x));
  for (const n of nodes) for (const x of all(n.title)) if (!names.has(normalize(x))) names.set(normalize(x), n.id);
  const out: Verdict = { strong: [], ok: [], weak: [] }, seen = new Set<string>();
  // The format asked for is "- Title {weak}". Chats also write a table, "Title: weak" or the word in their own language.
  for (const line of text.split('\n')) {
    const m = /^(.+?)\s*(?:[{([|]|[:—–-]\s)\s*([\p{L}]+)\s*[})\]|]*\s*$/u.exec(line.replace(/\*\*|`/g, '').trim()), verdict = m && WORDS[m[2]!.toLowerCase()];
    if (!verdict) continue;
    const title = m[1]!.replace(/^[|\s]+/, '').replace(/[|:\s]+$/, ''), id = names.get(normalize(title)) ?? names.get(normalize(title.replace(/^[-*•]\s*/, '').replace(/^#?\d+[.)]?\s+/, '')));
    if (id && !seen.has(id)) { seen.add(id); out[verdict].push(id); }
  }
  return out;
}

/** Somebody pasted a question of the interviewer instead of the result at its end. */
export const stillAsking = (text: string) => !/[{[(|]\s*(strong|ok|weak)/i.test(text);
