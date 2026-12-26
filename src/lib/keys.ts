import { useSyncExternalStore } from 'react';
import type { Service } from '../ai/providers.ts';

/**
 * The visitor's own AI keys on the published site. They stay in this browser, apart from the learning data and the settings,
 * so that they can never end up in a backup file.
 */
export type Keys = Partial<Record<Service, string>>;
const STORE = 'skillexp.ai';
const listeners = new Set<() => void>();
/** Used when the browser does not let the page store anything: the keys then last for this visit. */
let memory = '{}';
const raw = () => { try { return localStorage.getItem(STORE) ?? memory; } catch { return memory; } };
const parse = (text: string): Keys => { try { const k = JSON.parse(text) as Keys; return { ...(typeof k.gemini === 'string' && k.gemini ? { gemini: k.gemini } : {}), ...(typeof k.groq === 'string' && k.groq ? { groq: k.groq } : {}) }; } catch { return {}; } };

export const getKeys = (): Keys => parse(raw());
export function setKey(service: Service, value: string | undefined) {
  const next = getKeys();
  if (value) next[service] = value; else delete next[service];
  memory = JSON.stringify(next);
  try { if (Object.keys(next).length) localStorage.setItem(STORE, memory); else localStorage.removeItem(STORE); } catch { /* Kept in memory. */ }
  for (const f of listeners) f();
}
const listen = (f: () => void) => { listeners.add(f); addEventListener('storage', f); return () => { listeners.delete(f); removeEventListener('storage', f); }; };
export const useKeys = (): Keys => parse(useSyncExternalStore(listen, raw));
/** People paste whole lines such as GEMINI_API_KEY="..." */
export const cleanKey = (text: string) => text.trim().replace(/^\w+\s*=\s*/, '').replace(/^["']|["']$/g, '').trim();
