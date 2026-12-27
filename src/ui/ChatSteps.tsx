import { useMemo, useState, type ReactNode } from 'react';
import { parseOutline, readHead } from '../domain/outline.ts';
import { branchPrompt, deepenPrompt, morePrompt } from '../domain/chat-prompt.ts';
import { childrenOf, type Proposal } from '../domain/tree.ts';
import type { SkillMap, SkillNode, Text } from '../domain/types.ts';
import { numberText, useT } from '../i18n/index.ts';
import { play } from '../lib/sound.ts';
import { useStore } from '../store/store.ts';
import { Dialog, Icon } from './bits.tsx';
import type { Assist } from './hooks.ts';

const CHATS = [['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/'], ['Claude', 'https://claude.ai/new']] as const;
export const count = (l: Proposal[]): number => l.reduce((s, n) => s + 1 + count(n.children ?? []), 0);
const Step = ({ n, title, text, children }: { n: number; title: string; text: string; children: ReactNode }) => (
  <li className="flex gap-4"><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-accent font-black text-bg">{n}</span>
    <div className="min-w-0 flex-1"><p className="font-extrabold">{title}</p><p className="mb-3 text-sm text-muted">{text}</p>{children}</div></li>
);

/** Copy the question, ask a chat such as ChatGPT, paste the answer. Costs none of the site's AI. `missing` says what has to be written before the question makes sense. */
export function ChatSteps({ prompt, about, part, missing, options, value, onChange }: { prompt: () => string; about: string; part?: { n: number; all: number; more: string } | undefined; missing?: string | undefined; options?: ReactNode; value: string; onChange(v: string): void }) {
  const { t, lang } = useT();
  const [copied, setCopied] = useState<string>(), [closed, setClosed] = useState<string>();
  // The clipboard is closed to pages opened over plain http, for example from a phone in the same Wi-Fi.
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setCopied(text); setTimeout(() => setCopied(undefined), 4000); } catch { setClosed(text); } };
  const first = !!copied && copied !== part?.more;
  return (
    <ol className="flex flex-col gap-6">
      <Step n={1} title={t('chatStep1')} text={missing ?? about}>{options}
        <button type="button" className="key small go" disabled={!!missing} onClick={() => void copy(prompt())}><Icon name={first ? 'check' : 'file'} size={18} />{t(first ? 'chatCopied' : 'chatCopy')}</button>
        {closed && <label className="mt-3 block text-sm">{t('chatManual')}<textarea readOnly rows={5} className="mt-2 font-mono" value={closed} onFocus={(e) => e.currentTarget.select()} /></label>}
      </Step>
      <Step n={2} title={t('chatStep2')} text={t('chatStep2Hint')}>
        <div className="flex flex-wrap gap-2">{CHATS.map(([label, url]) => <a key={url} className="key small" href={url} target="_blank" rel="noreferrer">{label}</a>)}</div>
      </Step>
      <Step n={3} title={t('chatStep3')} text={t('chatStep3Hint')}>
        <textarea rows={6} className="font-mono" aria-label={t('chatStep3')} value={value} onChange={(e) => onChange(e.target.value)} />
        {part && <div className="mt-3"><p role="status" className="mb-2 text-sm font-bold">{t('chatPart', { n: numberText(lang, part.n), all: numberText(lang, part.all) })}</p>
          <button type="button" className="key small" onClick={() => void copy(part.more)}><Icon name={copied === part.more ? 'check' : 'file'} size={18} />{t(copied === part.more ? 'chatCopied' : 'chatMore')}</button></div>}
      </Step>
    </ol>
  );
}

const inside = (list: Proposal[], put: (x: string) => Text): Proposal[] => {
  const say = (x: Text) => (typeof x === 'string' ? put(x) : x);
  return list.map((p) => ({ ...p, title: say(p.title), ...(p.summary ? { summary: say(p.summary) } : {}), ...(p.objectives ? { objectives: p.objectives.map(say) } : {}),
    ...(p.practices ? { practices: p.practices.map((x) => ({ title: say(x.title), detail: say(x.detail), criteria: x.criteria.map(say) })) } : {}), ...(p.children ? { children: inside(p.children, put) } : {}) }));
};

/** Every skill as a line, whole layers left out from the bottom when a map is too large for one message. */
const outlineOf = (map: SkillMap, name: (x: Text) => string): string => {
  const lines: { d: number; text: string }[] = [];
  const walk = (id: string, d: number) => { for (const c of childrenOf(map, id)) { lines.push({ d, text: `${'  '.repeat(d)}- ${name(c.title)} {${c.level + 1}}` }); walk(c.id, d + 1); } };
  walk(map.rootId, 0);
  let deepest = lines.reduce((m, l) => Math.max(m, l.d), 0), left = lines;
  while (left.length > 1200 && deepest > 1) { deepest--; left = lines.filter((l) => l.d <= deepest); }
  return left.map((l) => l.text).join('\n') || '(empty)';
};

/** The same three steps for the branches of one skill, or, for the centre of the map, for everything the map still lacks. */
export function ChatBranches({ map, node, assist, onClose }: { map: SkillMap; node: SkillNode; assist: Assist; onClose(): void }) {
  const { t, name, lang } = useT();
  const [value, setValue] = useState(''), [nothing, setNothing] = useState(false);
  const whole = node.id === map.rootId;
  const list = useMemo(() => {
    const got = parseOutline(value), own = name(node.title).toLowerCase();
    // Some answers repeat the skill itself at the top.
    return got.length === 1 && got[0]!.children?.length && String(got[0]!.title).toLowerCase() === own ? got[0]!.children : got;
  }, [value, node, name]);
  const plan = useMemo(() => readHead(value).plan, [value]), more = whole ? morePrompt(list, plan) : undefined;
  const found = count(list);
  const prompt = () => {
    const c = assist.context(node);
    return whole ? deepenPrompt({ map: c.map, goal: c.goal, levels: c.levels, lang: c.lang, count: Object.keys(map.nodes).length - 1, outline: outlineOf(map, assist.name) }) : branchPrompt(c);
  };
  const add = () => {
    if (!useStore.getState().grow(map.id, node.id, inside(list, assist.put), 'ai')) { setNothing(true); return; }
    play('step'); onClose();
  };
  return (
    <Dialog title={whole ? t('deepTitle') : t('chatBranchesOf', { name: name(node.title) })} onClose={onClose}>
      {whole && <p className="mb-5 text-muted">{t('deepHint', { n: numberText(lang, Object.keys(map.nodes).length - 1) })}</p>}
      <ChatSteps about={t(whole ? 'deepContext' : 'chatContext')} prompt={prompt} part={more && plan ? { n: found, all: plan.reduce((s, b) => s + b.n, 0), more } : undefined} value={value} onChange={(v) => { setValue(v); setNothing(false); }} />
      {found > 0 && <p role="status" className="mt-5 flex items-center gap-2 font-extrabold"><Icon name="check" size={20} />{t('foundSkills', { n: numberText(lang, found) })}</p>}
      {(nothing || (value.trim().length > 40 && !found)) && <p role="alert" className="mt-5 text-warn">{t(nothing ? 'chatNothingNew' : 'noStructure')}</p>}
      <button type="button" className="key go mt-5" disabled={!found} onClick={add}>{t('chatAdd')}</button>
    </Dialog>
  );
}
