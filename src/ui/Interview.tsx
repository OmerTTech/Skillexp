import { useMemo, useState } from 'react';
import { askable, interviewPrompt, readInterview } from '../domain/interview.ts';
import type { SkillMap } from '../domain/types.ts';
import { useT } from '../i18n/index.ts';
import { play } from '../lib/sound.ts';
import { useStore } from '../store/store.ts';
import { Dialog, Icon } from './bits.tsx';
import { ChatSteps } from './ChatSteps.tsx';

const FEWEST = 3;

/** A chat assistant plays the interviewer; what it finds weak comes back as a review. */
export function InterviewKey({ map }: { map: SkillMap }) {
  const { t, name, lang } = useT();
  const progress = useStore((s) => s.progress[map.id]) ?? {};
  const [open, setOpen] = useState(false), [value, setValue] = useState('');
  const nodes = useMemo(() => askable(map, progress), [map, progress]);
  const got = useMemo(() => readInterview(value, Object.values(map.nodes).filter((n) => progress[n.id]?.completedAt)), [value, map, progress]);
  const n = got.strong.length + got.ok.length + got.weak.length;
  if (nodes.length < FEWEST) return <p className="text-sm text-muted">{t('interviewFew', { n: FEWEST })}</p>;
  const save = () => { useStore.getState().interviewed(map.id, got.weak, got.strong); play('step'); setOpen(false); setValue(''); };
  const list = (title: string, ids: string[]) => ids.length > 0 && <div><p className="font-extrabold">{title}</p><p>{ids.map((id) => name(map.nodes[id]!.title)).join(', ')}</p></div>;
  return <>
    <button type="button" className="key small" onClick={() => setOpen(true)}><Icon name="friends" size={18} />{t('interviewStart')}</button>
    {open && <Dialog title={t('interview')} onClose={() => setOpen(false)}>
      <ChatSteps about={t('interviewStep1')} talk={[t('interviewStep2'), t('interviewStep3')]} prompt={() => interviewPrompt({ map: name(map.title), goal: map.goal ?? '', lang, skills: nodes.map((x) => name(x.title)) })} value={value} onChange={setValue} />
      {n > 0 && <div role="status" className="mt-5 flex flex-col gap-3 rounded-xl bg-bg p-4">{list(t('interviewWeak'), got.weak)}{list(t('interviewOk'), got.ok)}{list(t('interviewStrong'), got.strong)}</div>}
      {value.trim().length > 40 && !n && <p role="alert" className="mt-5 text-warn">{t('interviewNone')}</p>}
      <button type="button" className="key go mt-5" disabled={!n} onClick={save}>{t('save')}</button>
    </Dialog>}
  </>;
}
