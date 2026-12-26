import { useMemo, useState, type ReactNode } from 'react';
import { parseOutline } from '../domain/outline.ts';
import { branchPrompt } from '../domain/chat-prompt.ts';
import type { Proposal } from '../domain/tree.ts';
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

/** The same three steps for the branches of one skill. */
export function ChatBranches({ map, node, assist, onClose }: { map: SkillMap; node: SkillNode; assist: Assist; onClose(): void }) {
  const { t, name, lang } = useT();
  const [value, setValue] = useState(''), [nothing, setNothing] = useState(false);
  const list = useMemo(() => {
    const got = parseOutline(value), own = name(node.title).toLowerCase();
    // Some answers repeat the skill itself at the top.
    return got.length === 1 && got[0]!.children?.length && String(got[0]!.title).toLowerCase() === own ? got[0]!.children : got;
  }, [value, node, name]);
  const found = count(list);
  const add = () => {
    if (!useStore.getState().grow(map.id, node.id, inside(list, assist.put), 'ai')) { setNothing(true); return; }
    play('step'); onClose();
  };
  return (
    <Dialog title={t('chatBranchesOf', { name: name(node.title) })} onClose={onClose}>
      <ChatSteps about={t('chatContext')} prompt={() => branchPrompt(assist.context(node))} value={value} onChange={(v) => { setValue(v); setNothing(false); }} />
      {found > 0 && <p role="status" className="mt-5 flex items-center gap-2 font-extrabold"><Icon name="check" size={20} />{t('foundSkills', { n: numberText(lang, found) })}</p>}
      {(nothing || (value.trim().length > 40 && !found)) && <p role="alert" className="mt-5 text-warn">{t(nothing ? 'chatNothingNew' : 'noStructure')}</p>}
      <button type="button" className="key go mt-5" disabled={!found} onClick={add}>{t('chatAdd')}</button>
    </Dialog>
  );
}
