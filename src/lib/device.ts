import { useEffect, useState } from 'react';

/** Chrome and Edge announce that the app can be installed; the event has to be kept until the user asks for it. */
interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let waiting: InstallEvent | undefined;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); waiting = e as InstallEvent; tell(); });
  addEventListener('appinstalled', () => { waiting = undefined; tell(); });
}
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** A function that opens the install dialog, or undefined where the browser offers none. */
export function useInstall(): (() => void) | undefined {
  const [, again] = useState(0);
  useEffect(() => { const l = () => again((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return waiting && (() => { const e = waiting!; waiting = undefined; void e.prompt().finally(tell); });
}
/** Asks the browser not to clear the maps when space runs low. */
export const keepStorage = () => { void navigator.storage?.persist?.().catch(() => false); };

/** Hands a file to the share sheet of a phone; false where that does not exist, so that the caller downloads it instead. */
export async function shareFile(file: File): Promise<boolean> {
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare?.({ files: [file] })) return false;
  try { await navigator.share({ files: [file] }); return true; } catch (e) { return (e as Error).name === 'AbortError'; }
}

/** Where this app lives, without the page that is open. */
export const siteAddress = () => location.origin + location.pathname;
/** On a phone the share sheet opens, elsewhere the file is saved. */
export async function giveFile(name: string, text: string): Promise<void> {
  const file = new File([text], name, { type: 'application/json' });
  if (await shareFile(file)) return;
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function useCopy(): [boolean, (text: string) => void] {
  const [done, setDone] = useState(false);
  const copy = (text: string) => {
    const ok = () => { setDone(true); setTimeout(() => setDone(false), 3000); };
    // The clipboard is closed to pages opened over plain http. The old way still works there.
    const old = () => {
      const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
      (document.querySelector('dialog[open]') ?? document.body).append(box); box.select();
      const worked = document.execCommand('copy'); box.remove();
      if (worked) ok(); else prompt('', text);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, old); else old();
  };
  return [done, copy];
}
