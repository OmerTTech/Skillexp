import { create } from 'zustand';
import { flushNow } from '../store/store.ts';

/** `next` is a new version that is downloaded and waits; `ready` puts the notice on the screen. */
export const useUpdate = create<{ ready: boolean; next?: ServiceWorker }>()(() => ({ ready: false }));
let asked = false;

/** Stores what is not stored yet, then opens the new version. */
export async function updateNow() {
  await flushNow();
  asked = true;
  const { next } = useUpdate.getState();
  if (next?.state === 'installed') next.postMessage('take-over'); else location.reload();
}

/** An old version that stays open stops working with the account service sooner or later. So a new one starts by itself, unless somebody is in the middle of something; then they are asked. */
export async function watchUpdates() {
  const sw = navigator.serviceWorker, first = !sw.controller;
  // Coming back from GitHub or Google the page is busy signing in.
  let busy = new URLSearchParams(location.search).has('code');
  for (const e of ['pointerdown', 'keydown', 'drop']) addEventListener(e, () => { busy = true; }, { once: true, capture: true });
  const offer = (next: ServiceWorker) => { useUpdate.setState({ next }); if (busy) useUpdate.setState({ ready: true }); else void updateNow().catch(() => useUpdate.setState({ ready: true })); };
  // Another tab may have started the new version; this one keeps what is on the screen until its owner agrees.
  sw.addEventListener('controllerchange', () => { if (asked) location.reload(); else if (!first) useUpdate.setState({ ready: true }); });
  const reg = await sw.register('./sw.js');
  if (reg.waiting && sw.controller) return offer(reg.waiting);
  const watch = (w: ServiceWorker | null) => w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) offer(w); });
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void reg.update().catch(() => { /* Offline. */ }); });
}
