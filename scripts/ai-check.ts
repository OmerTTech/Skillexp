/**
 * Asks every configured model three real questions and shows what came back. Uses about three requests per model.
 * Other models can be tried by name: npm run ai:check -- gemini-4-hydrogen
 */
import { join } from 'node:path';
import { extractJson } from '../src/ai/engine.ts';
import { prompts } from '../src/ai/prompts.ts';
import { checkGeminiKeys, ProviderError, providers } from '../src/ai/providers.ts';
import { answers, requests, type AiTask } from '../src/domain/ai-schema.ts';

try { process.loadEnvFile(join(import.meta.dirname, '../.env')); } catch { /* No file: the message below explains it. */ }
const all = providers(process.env);
if (!all.length) {
  console.log('\n.env dosyasında anahtar yok. GEMINI_API_KEY_1= ya da GROQ_API_KEY= satırına anahtarını yaz, kaydet ve yeniden dene.\n');
  process.exit(1);
}
const QUESTIONS: [string, AiTask, unknown][] = [
  ['Harita (az)', 'map', { title: 'Gitara', lang: 'az' }],
  ['Dal (tr)', 'expand', { lang: 'tr', map: 'Python', path: ['Python', 'Veri yapıları'], node: 'Veri yapıları', level: 0, levels: ['Temel', 'Orta', 'İleri'], siblings: ['Döngüler', 'Fonksiyonlar'] }],
  ['Hedef (en)', 'study', { lang: 'en', path: ['English', 'Tenses'], node: 'Present Perfect', level: 'B1' }],
];
const WHY: Record<number, string> = { 400: 'istek reddedildi', 401: 'anahtar geçersiz', 403: 'erişim yok', 404: 'model yok', 413: 'istek çok büyük', 429: 'kota dolu', 503: 'servis yoğun' };
interface Skill { title: string; children?: Skill[] }

async function one(p: (typeof all)[number], model: string, [label, task, body]: (typeof QUESTIONS)[number]) {
  const request = requests[task].parse(body), t0 = performance.now();
  const { system, user } = (prompts[task] as (r: unknown, m: string) => { system: string; user: string })(request, '');
  let result: string;
  try {
    const answer = answers[task].safeParse(extractJson(await p.call(model, system, user, AbortSignal.timeout(60_000), task)));
    if (!answer.success) result = 'cevap biçime uymadı';
    else if ('nodes' in answer.data) {
      const titles = (answer.data.nodes as Skill[]).flatMap((n) => [n.title, ...(n.children ?? []).map((c) => c.title)]).map((x) => x.toLowerCase());
      result = `tamam, ${titles.length} beceri, ${titles.length - new Set(titles).size} tekrar. Örnek: ${titles.slice(0, 3).join(', ')}`;
    } else result = 'tamam';
  } catch (e) { result = e instanceof ProviderError ? `${e.status} ${WHY[e.status] ?? 'hata'}` : (e as Error).name === 'TimeoutError' ? '60 saniyede cevap gelmedi' : 'bağlantı kurulamadı'; }
  console.log(`${model.padEnd(24)} ${label.padEnd(12)} ${((performance.now() - t0) / 1000).toFixed(1).padStart(5)} sn  ${result}`);
}
console.log(`\nBağlı servisler: ${all.map((p) => p.name).join(', ')}`);
for (const k of await checkGeminiKeys(process.env)) console.log(`  ${k.name}: ${k.ok ? 'geçerli' : k.status ? `kabul edilmedi (${k.status})` : 'bağlantı kurulamadı'}`);
console.log();
const asked = process.argv.slice(2);
if (asked.length) for (const p of all) p.models = asked.filter((m) => (p.name === 'Gemini') === /^gemini/.test(m));
// Each model has its own quota, so models run side by side and the questions for one model in turn.
await Promise.all(all.flatMap((p) => p.models.map(async (m) => { for (const q of QUESTIONS) await one(p, m, q); })));
console.log();
