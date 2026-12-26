import { useEffect, useState } from 'react';
import { useT } from '../i18n/index.ts';
import { deleteAccount, services, signIn, signOut, useAccount, type LoginService } from '../sync/account.ts';
import { Dialog, Icon } from './bits.tsx';

const NAMES: Record<LoginService, string> = { google: 'Google', github: 'GitHub' };

export function Account() {
  const { t } = useT();
  const { state, email, sync, refused } = useAccount();
  const [ways, setWays] = useState<LoginService[] | 'failed'>(), [busy, setBusy] = useState(false), [asking, setAsking] = useState(false), [failed, setFailed] = useState(false);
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
        <button type="button" className="key small text-warn" disabled={busy} onClick={() => setAsking(true)}>{t('accountDelete')}</button></div>
      <p className="mt-3 text-sm text-muted">{t('signOutHint')}</p>
      {failed && <p role="alert" className="mt-3 text-warn">{t('accountFailed')}</p>}
      {asking && <Dialog title={t('accountDelete')} onClose={() => setAsking(false)}><p className="mb-5">{t('accountDeleteAsk')}</p>
        <div className="flex flex-wrap gap-3"><button type="button" className="key" onClick={() => setAsking(false)}>{t('cancel')}</button><button type="button" className="key text-warn" disabled={busy} onClick={() => { setAsking(false); void run(deleteAccount); }}>{t('accountDeleteYes')}</button></div></Dialog>}
    </>
  );
  return (
    <>
      <p className="pt-1.5">{t('accountWhy')}</p>
      <div className="my-4 flex flex-wrap gap-3">{Array.isArray(ways) && ways.map((w, i) => <button key={w} type="button" className={`key ${i ? '' : 'go'}`} disabled={busy} onClick={() => void run(() => signIn(w))}>{t('signInWith', { name: NAMES[w] })}</button>)}</div>
      {(ways === 'failed' || ways?.length === 0) && <p role="alert" className="mb-4 text-warn">{t('accountUnreachable')}</p>}
      {(refused || failed) && <p role="alert" className="mb-4 text-warn">{t('signInFailed')}</p>}
      <p className="text-sm text-muted">{t('accountPrivacy')}</p>
    </>
  );
}
