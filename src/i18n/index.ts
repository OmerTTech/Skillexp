import { useCallback } from 'react';
import type { Lang, Text } from '../domain/types.ts';
import { tx } from '../domain/tree.ts';
import { useStore } from '../store/store.ts';
import { az } from './az.ts';
import { en } from './en.ts';
import { tr, type Key } from './tr.ts';

export type { Key };
export const LANGS: Record<Lang, string> = { az: 'Azərbaycanca', en: 'English', tr: 'Türkçe' };
export const DICT: Record<Lang, Record<Key, string>> = { az, en, tr };
type Vars = Record<string, string | number>;
export const translate = (lang: Lang, key: Key, vars?: Vars): string =>
  DICT[lang][key].replace(/\{(\w+)\}/g, (m, k: string) => String(vars?.[k] ?? m));

export function useT() {
  const lang = useStore((s) => s.settings.lang);
  const t = useCallback((key: Key, vars?: Vars) => translate(lang, key, vars), [lang]);
  const name = useCallback((text: Text | undefined) => tx(text, lang), [lang]);
  return { t, name, lang };
}
export type T = ReturnType<typeof useT>['t'];
/** Percent signs go before the number in Turkish and after it elsewhere. */
export const percent = (lang: Lang, n: number) => (lang === 'tr' ? `%${n}` : `${n}%`);
/** Measured minutes, as people say them. */
export const timeText = (t: T, min: number) => (min < 60 ? t('minutesOnly', { n: min }) : t('hoursMinutes', { h: Math.floor(min / 60), m: min % 60 }));
export const hoursText = (t: T, [a, b]: [number, number]) => (a === b ? t('hoursOne', { a }) : t('hours', { a, b }));

// Browsers ship no Azerbaijani calendar names and fall back to "M12", so these are written out.
const AZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
const AZ_DAYS = ['B.', 'B.e.', 'Ç.a.', 'Ç.', 'C.a.', 'C.', 'Ş.'];
export const dateText = (lang: Lang, d: Date) => (lang === 'az' ? `${d.getDate()} ${AZ_MONTHS[d.getMonth()]}` : d.toLocaleDateString(lang, { day: 'numeric', month: 'short' }));
export const dayText = (lang: Lang, d: Date) => (lang === 'az' ? AZ_DAYS[d.getDay()]! : d.toLocaleDateString(lang, { weekday: 'short' }));
export const numberText = (lang: Lang, n: number) => n.toLocaleString(lang === 'en' ? 'en' : 'tr');
