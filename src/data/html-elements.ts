import type { Proposal } from '../domain/tree.ts';
import type { Text } from '../domain/types.ts';

/**
 * Current elements of the HTML Living Standard (https://html.spec.whatwg.org/multipage/#toc-semantics),
 * grouped the way the standard groups them. `!` marks what everyday pages need, `?` what is rare.
 */
const GROUPS: [Text, string][] = [
  [{ en: 'Document metadata', tr: 'Belge üst verisi', az: 'Sənəd metaməlumatı' }, '!html !head !title base? !link !meta !style'],
  [{ en: 'Sectioning', tr: 'Bölümleme', az: 'Bölmələr' }, '!body article !section !nav aside !h1 !h2 !h3 h4 h5 h6 hgroup? !header !footer address? !main search?'],
  [{ en: 'Text blocks', tr: 'Metin blokları', az: 'Mətn blokları' }, '!p hr pre blockquote !ol !ul menu? !li dl dt dd figure figcaption !div'],
  [{ en: 'Inline text', tr: 'Satır içi metin', az: 'Sətirdaxili mətn' }, '!a !em !strong small s? cite q? dfn? abbr ruby? rt? rp? data? time !code var? samp? kbd sub sup i b u? mark bdi? bdo? !span !br wbr?'],
  [{ en: 'Edits', tr: 'Düzenlemeler', az: 'Düzəlişlər' }, 'ins del'],
  [{ en: 'Images and media', tr: 'Görsel ve medya', az: 'Şəkil və media' }, '!img picture source video audio track svg map? area?'],
  [{ en: 'Embedded content', tr: 'Gömülü içerik', az: 'Daxil edilmiş məzmun' }, 'iframe embed? object? math?'],
  [{ en: 'Tables', tr: 'Tablo elemanları', az: 'Cədvəl elementləri' }, '!table caption colgroup? col? !tbody !thead tfoot !tr !td !th'],
  [{ en: 'Form elements', tr: 'Form elemanları', az: 'Forma elementləri' }, '!form !label !input !button !select datalist optgroup? !option !textarea output? progress meter? fieldset legend'],
  [{ en: 'Interactive', tr: 'Etkileşimli', az: 'İnteraktiv' }, 'details summary dialog'],
  [{ en: 'Scripting and components', tr: 'Betik ve bileşen', az: 'Skript və komponent' }, '!script noscript? template slot canvas'],
];

export const htmlElements = (): Proposal[] =>
  GROUPS.map(([title, list]) => ({
    title, tier: 'recommended', level: 0, hours: [1, 3],
    children: list.split(' ').map((raw) => ({
      title: `<${raw.replace(/[!?]/, '')}>`, leaf: true, hours: [0.5, 0.5],
      tier: raw.startsWith('!') ? 'core' : raw.endsWith('?') ? 'optional' : 'recommended', level: raw.endsWith('?') ? 1 : 0,
    })),
  }));
