import { useEffect, useState, type FormEvent } from 'react';
import { useT } from '../i18n/index.ts';
import { deleteAccount, enterCode, sendCode, services, setPassword, signIn, signOut, useAccount, withPassword, type LoginProblem, type LoginService } from '../sync/account.ts';
import { Dialog, Icon } from './bits.tsx';
import { Human, HUMAN_CHECK } from './Human.tsx';

const NAMES: Record<LoginService, string> = { google: 'Google', github: 'GitHub' };

export function Account() {
  const { t } = useT();
  const { state, email, sync, refused } = useAccount();
  const [ways, setWays] = useState<(LoginService | 'email')[] | 'failed'>(), [busy, setBusy] = useState(false), [asking, setAsking] = useState(false), [renewing, setRenewing] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => {
    if (state !== 'out') return;
    let on = true;
    services().then((w) => on && setWays(w), () => on && setWays('failed'));
    return () => { on = false; };
  }, [state]);
  const run = async (work: () => Promise<unknown>) => { setBusy(true); setFailed(false); try { await work(); } catch { setFailed(true); } setBusy(false); };

  if (state === 'checking') return <p className="pt-1.5 text-muted">{t('loading')}</p>;
  if (state === 'in') return (
    <>
      <p className="break-all pt-1.5 font-extrabold">{email ?? t('accountIn')}</p>
      <p role="status" className={`mt-1 flex items-center gap-2 ${sync === 'failed' ? 'text-warn' : 'text-muted'}`}>{sync === 'done' && <Icon name="check" size={18} />}{t(`sync_${sync}`)}</p>
      <div className="mt-4 flex flex-wrap gap-3"><button type="button" className="key small" disabled={busy} onClick={() => void run(signOut)}>{t('signOut')}</button>
        <button type="button" className="key small" onClick={() => setRenewing(true)}>{t('passSet')}</button>
        <button type="button" className="key small text-warn" disabled={busy} onClick={() => setAsking(true)}>{t('accountDelete')}</button></div>
      <p className="mt-3 text-sm text-muted">{t('signOutHint')}</p>
      {failed && <p role="alert" className="mt-3 text-warn">{t('accountFailed')}</p>}
      {renewing && <NewPassword onClose={() => setRenewing(false)} />}
      {asking && <Dialog title={t('accountDelete')} onClose={() => setAsking(false)}><p className="mb-5">{t('accountDeleteAsk')}</p>
        <div className="flex flex-wrap gap-3"><button type="button" className="key" onClick={() => setAsking(false)}>{t('cancel')}</button><button type="button" className="key text-warn" disabled={busy} onClick={() => { setAsking(false); void run(deleteAccount); }}>{t('accountDeleteYes')}</button></div></Dialog>}
    </>
  );
  return (
    <>
      <p className="pt-1.5">{t('accountWhy')}</p>
      <div className="my-4 flex flex-wrap gap-3">{Array.isArray(ways) && ways.filter((w) => w !== 'email').map((w, i) => <button key={w} type="button" className={`key ${i ? '' : 'go'}`} disabled={busy} onClick={() => void run(() => signIn(w))}>{t('signInWith', { name: NAMES[w] })}</button>)}</div>
      {Array.isArray(ways) && ways.includes('email') && <EmailLogin first={ways.length === 1} />}
      {(ways === 'failed' || ways?.length === 0) && <p role="alert" className="mb-4 text-warn">{t('accountUnreachable')}</p>}
      {(refused || failed) && <p role="alert" className="mb-4 text-warn">{t('signInFailed')}</p>}
      <p className="text-sm text-muted">{t('accountPrivacy')}</p>
    </>
  );
}

/** A password field whose content can be shown. */
function Secret({ id, label, fresh, again, value, onChange }: { id: string; label: string; fresh: boolean; again?: boolean; value: string; onChange(v: string): void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <div><label className="font-bold" htmlFor={id}>{label}</label>
      <div className="relative mt-1.5"><input id={id} type={open ? 'text' : 'password'} required minLength={fresh ? 8 : undefined} maxLength={72} autoComplete={fresh ? 'new-password' : 'current-password'} className="!pr-24" value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="absolute inset-y-0 right-1 rounded-xl px-3 text-sm font-bold text-accent" aria-pressed={open} onClick={() => setOpen(!open)}>{t(open ? 'passHide' : 'passShow')}</button></div>
      {fresh && !again && <p className="mt-1 text-sm text-muted">{t('passHint')}</p>}</div>
  );
}

function EmailLogin({ first }: { first: boolean }) {
  const { t } = useT();
  const [step, setStep] = useState<'in' | 'up' | 'forgot' | 'confirm' | 'renew'>('in');
  const [email, setEmail] = useState(''), [password, setPass] = useState(''), [again, setAgain] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState<LoginProblem>();
  // The check is loaded only when somebody starts to fill in the form.
  const [awake, setAwake] = useState(false), [token, setToken] = useState<string>(), [tries, setTries] = useState(0);
  const turn = (to: typeof step) => { setStep(to); setProblem(undefined); setCode(''); setPass(''); setAgain(''); };
  const letter = step === 'confirm' || step === 'renew', address = email.trim();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 'renew' && password !== again) { setProblem('differ'); return; }
    setBusy(true); setProblem(undefined);
    try {
      const answer = letter ? await enterCode(address, code.replace(/\s/g, ''), step === 'renew' ? password : undefined) : step === 'forgot' ? await sendCode(address, token) : await withPassword(address, password, step === 'up', token);
      if (answer === 'unconfirmed') turn('forgot');
      if (answer === 'sent') turn('renew'); else if (answer === 'confirm') turn('confirm'); else if (answer !== 'done') setProblem(answer);
    } catch { setProblem('failed'); }
    setBusy(false); setToken(undefined); setTries((n) => n + 1);
  };
  return (
    <form onSubmit={(e) => void submit(e)} onChange={() => setAwake(true)} className="mb-4 flex max-w-md flex-col gap-3">
      {!first && <p className="text-muted">{t('mailOr')}</p>}
      {letter ? <p role="status">{t('mailSent', { email: address })}</p>
        : <div><label className="font-bold" htmlFor="mail">{t('mail')}</label><input id="mail" type="email" required autoComplete="email" className="mt-1.5" value={email} onChange={(e) => setEmail(e.target.value)} /></div>}
      {letter && <div><label className="font-bold" htmlFor="mail-code">{t('mailCode')}</label><input id="mail-code" autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="[\d\s]{6,14}" className="mt-1.5 !text-xl tabular-nums tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} /></div>}
      {(step === 'in' || step === 'up' || step === 'renew') && <Secret key={step} id="pass" fresh={step !== 'in'} label={t(step === 'renew' ? 'passNew' : 'pass')} value={password} onChange={setPass} />}
      {step === 'renew' && <Secret id="pass-again" fresh again label={t('passAgain')} value={again} onChange={setAgain} />}
      {problem && <p role="alert" className="text-warn">{t(problem === 'failed' ? 'signInFailed' : `mail_${problem}`)}</p>}
      <button type="submit" className={`key ${first || step !== 'in' ? 'go' : ''}`} disabled={busy || (HUMAN_CHECK && awake && !letter && !token)}>{t(step === 'up' ? 'signUp' : step === 'forgot' ? 'mailSend' : 'signIn')}</button>
      <div className="flex flex-wrap justify-between gap-x-4">
        <button type="button" className="key quiet !px-0" onClick={() => turn(step === 'in' ? 'up' : 'in')}>{t(step === 'in' ? 'signUpAsk' : step === 'up' ? 'signInAsk' : 'mailBack')}</button>
        {step === 'in' && <button type="button" className="key quiet !px-0" onClick={() => turn('forgot')}>{t('passForgot')}</button>}
      </div>
      {/* Appears while somebody types, never on a click: the window grows, and a button would slip away from under the pointer. */}
      {HUMAN_CHECK && awake && !letter && <Human key={tries} onToken={setToken} />}
    </form>
  );
}

function NewPassword({ onClose }: { onClose(): void }) {
  const { t } = useT();
  const [value, setValue] = useState(''), [again, setAgain] = useState(''), [busy, setBusy] = useState(false), [answer, setAnswer] = useState<LoginProblem | 'done' | 'differ'>();
  const submit = async (e: FormEvent) => { e.preventDefault(); if (value !== again) { setAnswer('differ'); return; } setBusy(true); setAnswer(await setPassword(value).catch(() => 'failed' as const)); setBusy(false); };
  return <Dialog title={t('passSet')} onClose={onClose}>{answer === 'done' ? <p role="status">{t('passDone')}</p>
    : <form onSubmit={(e) => void submit(e)} className="flex max-w-md flex-col gap-4"><Secret id="new-pass" fresh label={t('passNew')} value={value} onChange={setValue} /><Secret id="new-pass-again" fresh again label={t('passAgain')} value={again} onChange={setAgain} />
      {answer && <p role="alert" className="text-warn">{t(answer === 'differ' ? 'mail_differ' : answer === 'weak' ? 'mail_weak' : 'accountFailed')}</p>}<button type="submit" className="key go" disabled={busy}>{t('save')}</button></form>}</Dialog>;
}
