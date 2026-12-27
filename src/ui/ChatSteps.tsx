import { useMemo, useRef, useState, type ReactNode } from 'react';
import { parseOutline, readHead } from '../domain/outline.ts';
import { studyAnswer } from '../domain/ai-schema.ts';
import { extractJson } from '../domain/json.ts';
import { branchPrompt, deepenPrompt, studyPrompt } from '../domain/chat-prompt.ts';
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
export function ChatSteps({ prompt, about, talk, part, missing, options, value, onChange }: { prompt: () => string; about: string; /** Other words for steps 2 and 3, when a conversation and not a map comes back. */ talk?: [string, string?]; part?: { n: number; all: number } | undefined; missing?: string | undefined; options?: ReactNode; value?: string; /** Left out when the answer is read in the chat and nothing comes back. */ onChange?(v: string): void }) {
  const { t, lang } = useT();
  const [copied, setCopied] = useState(false), [closed, setClosed] = useState<string>(), [file, setFile] = useState<string>(), [over, setOver] = useState(false), [broken, setBroken] = useState(false), input = useRef<HTMLInputElement>(null);
  // The clipboard is closed to pages opened over plain http, for example from a phone in the same Wi-Fi.
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { setClosed(text); } };
  // A large map comes as a file. It is not shown as text: tens of thousands of lines would only slow the page down.
  const load = async (f: File | undefined) => {
    if (!f) return;
    setBroken(false);
    try { const text = await f.text(); onChange?.(text); setFile(f.name); } catch (e) { console.warn('[file]', e); setBroken(true); }
  };
  return (
    <ol className="flex flex-col gap-6">
      <Step n={1} title={t('chatStep1')} text={missing ?? about}>{options}
        <button type="button" className="key small go" disabled={!!missing} onClick={() => void copy(prompt())}><Icon name={copied ? 'check' : 'file'} size={18} />{t(copied ? 'chatCopied' : 'chatCopy')}</button>
        {closed && <label className="mt-3 block text-sm">{t('chatManual')}<textarea readOnly rows={5} className="mt-2 font-mono" value={closed} onFocus={(e) => e.currentTarget.select()} /></label>}
      </Step>
      <Step n={2} title={t('chatStep2')} text={talk?.[0] ?? t('chatStep2Hint')}>
        <div className="flex flex-wrap gap-2">{CHATS.map(([label, url]) => <a key={url} className="key small" href={url} target="_blank" rel="noreferrer">{label}</a>)}</div>
      </Step>
      {onChange && <Step n={3} title={t('chatStep3')} text={talk?.[1] ?? t('chatStep3Hint')}>
        <div className={`rounded-xl ${over ? 'outline-3 outline-offset-4 outline-accent' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); void load(e.dataTransfer.files[0]); }}>
          {file ? <p className="flex items-center gap-3 rounded-xl bg-high px-4 py-2.5"><Icon name="file" size={18} /><strong className="min-w-0 flex-1 truncate">{file}</strong>
            <button type="button" className="key quiet" aria-label={`${t('remove')}: ${file}`} onClick={() => { setFile(undefined); onChange(''); }}><Icon name="close" size={18} /></button></p>
            : <textarea rows={6} className="font-mono" aria-label={t('chatStep3')} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />}
        </div>
        <input ref={input} type="file" accept=".txt,.md,.csv,text/plain" className="hidden" data-testid="answer-file" onChange={(e) => { const box = e.target; void load(box.files?.[0]).finally(() => { box.value = ''; }); }} />
        {!talk && <button type="button" className="key small mt-3" onClick={() => input.current?.click()}><Icon name="file" size={18} />{t('chatFile')}</button>}
        {broken && <p role="alert" className="mt-3 text-sm text-warn">{t('doc_broken')}</p>}
        {part && part.n < part.all * 0.9 && <p role="status" className="mt-3 text-sm font-bold">{t('chatPart', { n: numberText(lang, part.n), all: numberText(lang, part.all) })}</p>}
      </Step>}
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
  while (left.length > 4000 && deepest > 1) { deepest--; left = lines.filter((l) => l.d <= deepest); }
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
  const plan = useMemo(() => readHead(value).plan, [value]);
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
      <ChatSteps about={t(whole ? 'deepContext' : 'chatContext')} prompt={prompt} part={whole && found && plan ? { n: found, all: plan.reduce((s, b) => s + b.n, 0) } : undefined} value={value} onChange={(v) => { setValue(v); setNothing(false); }} />
      {found > 0 && <p role="status" className="mt-5 flex items-center gap-2 font-extrabold"><Icon name="check" size={20} />{t('foundSkills', { n: numberText(lang, found) })}</p>}
      {(nothing || (value.trim().length > 40 && !found)) && <p role="alert" className="mt-5 text-warn">{t(nothing ? 'chatNothingNew' : 'noStructure')}</p>}
      <button type="button" className="key go mt-5" disabled={!found} onClick={add}>{t('chatAdd')}</button>
    </Dialog>
  );
}

/** Goals and tasks for one skill, made in a chat. */
export function ChatStudy({ map, node, assist, onClose }: { map: SkillMap; node: SkillNode; assist: Assist; onClose(): void }) {
  const { t, name, lang } = useT();
  const [value, setValue] = useState('');
  const got = useMemo(() => { const r = studyAnswer.safeParse(extractJson(value)); return r.success ? r.data : undefined; }, [value]);
  const c = assist.context(node);
  return (
    <Dialog title={`${name(node.title)}: ${t('explain')}`} onClose={onClose}>
      <ChatSteps about={t('chatContext')} talk={[t('chatStep2Hint'), t('studyStep3')]} prompt={() => studyPrompt({ path: c.path, node: c.node, level: name(map.levels[node.level] ?? ''), children: c.existing, lang })} value={value} onChange={setValue} />
      {got && <div role="status" className="mt-5 rounded-xl bg-bg p-4"><p className="font-extrabold">{got.summary}</p><ul className="mt-2 list-disc pl-5">{got.objectives.map((o) => <li key={o}>{o}</li>)}</ul></div>}
      {value.trim().length > 40 && !got && <p role="alert" className="mt-5 text-warn">{t('studyNone')}</p>}
      <button type="button" className="key go mt-5" disabled={!got} onClick={() => { assist.learn(node, got!); play('step'); onClose(); }}>{t('save')}</button>
    </Dialog>
  );
}
