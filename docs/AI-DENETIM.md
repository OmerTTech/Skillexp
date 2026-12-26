# AI denetim raporu

26 Aralık 2026. Model bilgileri resmî belgelerden okundu, koddaki sorunlar çalıştırılarak denendi. Aynı akşam gerçek anahtarlarla da ölçüldü, sonuçlar aşağıda. **Önerilen mimari aynı gün uygulandı**; durum için aşağıdaki "Uygulama durumu" bölümüne bak.

## Kısa sonuç

1. Ücretsiz Gemini modelleri arasında Flash-Lite'tan güçlüleri var: `gemini-4-hydrogen`, `gemini-helium`, `gemini-3.8-flash`. ChatGPT'nin önerisinde bunlar yoktu.
2. Büyük haritayı Groq'a vermek ücretsiz planda riskli: dakikada 8.000 token sınırı var. Harita işi Gemini'nin, küçük dal işi Groq'un olmalı.
3. Önerilen "dalı açınca üret" yöntemi zaten kurulu. Asıl eksikler doğrulamanın fazla sert olması ve kotası dolan modelin unutulması.
4. 12 anahtar arasında geçiş önermiyorum. Yerine her biri ayrı kotaya sahip birkaç model kullanılmalı.

## Modeller

| Model | Durum | Ücretsiz | Şema desteği | Not |
|---|---|---|---|---|
| `gemini-4-hydrogen` | Stable | Evet | Var | Düşünme seviyesi low–xhigh |
| `gemini-helium` | Stable | Evet | Var | Çok sayıda iş için; minimal–xhigh |
| `gemini-3.8-flash` | Stable | Evet | Var | low–high |
| `gemini-3.6-flash` | Stable | Evet | Var | Bir önceki nesil |
| `gemini-3.5-flash-lite` | Stable | Evet | Var | Düşük gecikme için |
| `gemini-3.1-flash-lite` | Stable | Evet | Var | En erken kapanış 7 Mayıs 2027; yerine 3.5 Flash-Lite öneriliyor |
| `gemini-2.5-flash-lite` | Kısıtlı | Evet | Bakılmadı | Kapanmadı, ama yalnızca 2.5'i daha önce kullananlara açık. **Çıkarıldı** |
| `openai/gpt-oss-120b` | Production | Evet | Kesin (`strict`) | Groq'a göre 500 token/sn |
| `openai/gpt-oss-20b` | Production | Evet | Kesin (`strict`) | Groq'a göre 1000 token/sn |
| `qwen/qwen3.8-27b` | Preview | Evet | Kesin (`strict`) | Yedek adayı, ana model değil |
| `minimaxai/minimax-m2.7`, `meta-models/muse-spark-open` | Preview | Limit tablosunda yok | Minimax listede yok, Muse var | Şimdilik önermiyorum |

`gemini-4-carbon` ve `gemini-4-neon` için ücretsiz katman yok.

**Ücretli fiyatlar** (1 milyon token, giriş / çıkış): Hydrogen ve Helium 1,50 / 7,50 $. 3.8 Flash 0,75 / 3,75 $, 1 Ocak 2027'den sonra 1,50 / 7,50 $. gpt-oss-120b 0,33 / 0,71 $. gpt-oss-20b 0,17 / 0,36 $. Ücretsiz katmanda kalındığı sürece ödeme yok.

**Ücretsiz sınırlar.** Groq tablosu her iki gpt-oss modeli ve Qwen için dakikada 10 istek, günde 100 istek, dakikada 8.000 ve günde 200.000 token gösteriyor (sayfada planın adı seçilemedi; değerler ücretsiz plana uyuyor). Google, metin modellerinin ücretsiz sayılarını belgede vermiyor; anahtarını aldıktan sonra https://aistudio.google.com/rate-limit sayfasında görürsün.

**Bilinmeyenler.** Azerbaycanca ve Türkçe kalite, gerçek gecikme ve gerçek kota. Bunlar için resmî bir karşılaştırma bulmadım, tahmin de yazmadım.

## 12 Gemini anahtarı

- Google'ın sınırı **anahtar başına değil, proje başına**. Aynı projedeki 12 anahtar tek kotayı paylaşır, geçiş hiçbir şey kazandırmaz.
- Anahtarlar farklı proje ya da hesaplardaysa geçiş, sınırı aşmak için kullanılmış olur. Google API Şartları (2d) belgelenmiş sınırları dolanmayı yasaklıyor ve ihlalde erişimin kesilebileceğini söylüyor (3a). Hesabını riske atacağı için bunu kurmuyorum.
- Kurallara uygun yol: sınırlar **modele göre ayrı**. Tek anahtarla beş Gemini modeli, artı iki Groq modeli, yedi ayrı kota demek. İstersen OpenRouter'ın `:free` modelleri de eklenir (günde 50 istek; ek hesap açmak limiti artırmıyor).

## Mevcut sistem: iyi olanlar

- **Parça parça üretim var.** İlk harita iki katman üretir. Daha derini, sen bir beceriyi merkeze alınca yalnızca o dal için istenir ve kaydedilir.
- **Görevler ayrı:** harita, dal açma, çalışma hedefleri, pratik kontrolü.
- **Döngü kontrolü** önkoşulları hem doğrudan hem hiyerarşi üzerinden denetler.
- **Üst-alt bütünlüğü** güvende: kimlikleri model değil uygulama verir, var olan beceriler değişmez.
- Anahtarlar tarayıcıya gitmez, sağlayıcı hatasında sıradaki modele geçilir.

## Bulunan sorunlar

| # | Sorun | Denemede görülen | Önem |
|---|---|---|---|
| 1 | Bir dalda 16'dan fazla beceri gelirse dalın **tamamı sessizce siliniyor** | 17 alt beceri geldi, 0 kaldı | Yüksek |
| 2 | Tek bozuk beceri bütün cevabı çöpe atıyor | 9 sağlam + 1 bozuk: reddedildi | Yüksek |
| 3 | Kotası dolan model hatırlanmıyor, her istekte yeniden deneniyor | 3 istekte 6 boş çağrı | Yüksek |
| 4 | Her görev aynı model sırasını kullanıyor | Kodda tek liste var | Orta |
| 5 | Modele JSON şeması gönderilmiyor, yalnızca "JSON yaz" deniyor | Kodda `json_object` | Orta |
| 6 | Toplam süre sınırı yok | 6 model × 60 sn, en kötü durumda 6 dakika | Orta |
| 7 | Geçici hatada (503) aynı model kısa beklemeyle yeniden denenmiyor | Kodda yok | Orta |
| 8 | Aynı beceri iki ayrı dalda uyarısız tekrar edebiliyor | "Closures" iki dalda oluştu | Orta |
| 9 | 40 katmandan derinde AI isteği reddediliyor | 41. katmanda hata 400 | Düşük |
| 10 | Yeni Gemini modelleri `temperature` ayarını yok sayıyor; belge kaldırılmasını öneriyor | Belge | Düşük |

Groq'un 8.000 token sınırı: örnek bir harita cevabı 10.000–13.000 karakter. Türkçede token başına yaklaşık 3 karakter varsayarsak tek başına 3.300–4.400 token eder. Ders dosyası ve modelin düşünme payı eklenince sınır kolayca aşılır.

## Önerilen mimari

| Görev | 1. tercih | Yedekler |
|---|---|---|
| Harita çıkarma | `gemini-helium` | `gemini-4-hydrogen`, `gemini-3.5-flash-lite`, `gpt-oss-120b` |
| Dal açma | `gemini-3.5-flash-lite` | `gemini-helium`, `gpt-oss-120b`, `gpt-oss-20b` |
| Hedef ve pratik yazma | `gemini-3.5-flash-lite` | `gpt-oss-120b`, `gpt-oss-20b` |
| Pratik kontrolü | `gemini-helium` | `gemini-3.5-flash-lite`, `gpt-oss-120b` |

### Gerçek anahtarlarla ölçüm (26 Aralık 2026 akşamı)

Aynı soru: Azerbaycanca "Gitara" haritası. Az sayıda deneme yapıldı, süreler saate göre değişir.

| Model | Süre | Sonuç |
|---|---|---|
| `gemini-helium` | 27–28 sn | 49–50 beceri, doğal Azerbaycanca; bir denemede 60 saniyeyi aştı, birinde 503 |
| `gemini-4-hydrogen` | 27 sn | 50 beceri; dört denemenin üçünde 60–75 saniyede cevap vermedi |
| `gemini-3.5-flash-lite` | 9 sn | 21–26 beceri; bir denemede 503 |
| `gemini-3.8-flash` | 60 sn'de cevap yok | Kısa soruda 45 sn |
| `gemini-3.6-flash` | 55 sn'de cevap yok | Diğer sorularda 503 |
| `gpt-oss-120b` | 3–5 sn | 24–30 beceri; Azerbaycancaya İngilizce karıştırıyor |

Bunun üzerine: Groq cevabı 3.072 token'da kesiliyordu, sınır yükseltildi. Bir model uzun süre susarsa sıradaki onunla birlikte başlatılıyor ve ilk iyi cevap kullanılıyor. Uygulamada dört görev de gerçek modellerle denendi: harita 29, dal 5, hedef 2, pratik kontrolü 6 saniye.

Akış: görev → o görevin model listesi → kotası dolu olanları atla → şemayla iste → doğrula ve onar → haritaya ekle.

1. **Onarıcı doğrulama** (sorun 1, 2): fazlası kesilir, bozuk beceri atılır, sağlamlar kalır. En çok bu fark ettirir.
2. **Model hafızası** (3): 429 alan model, sağlayıcının söylediği süre kadar atlanır; süre yoksa 1 dakika, her tekrarda daha uzun.
3. **Göreve göre sıra** (4): `AI_MAP`, `AI_EXPAND`, `AI_STUDY`, `AI_REVIEW` satırları. Boş bırakılırsa bugünkü sıra geçerli.
4. **JSON şeması** (5): Groq'ta `strict: true`, Gemini'de şema alanı. Uygulamanın kendi kontrolü yine kalır.
5. **Süre ve tekrar** (6, 7): toplam 90 saniye; 503'te bir kez, kısa beklemeyle yeniden deneme.
6. **Dallar arası tekrar** (8): yasaklamak yanlış olur, aynı ad iki dalda gerçekten farklı olabilir. Modele haritadaki benzer adlar gönderilir, kalan tekrar ekranda gösterilir.
7. **Ölçüm komutu:** `npm run ai:check` aynı üç konuyu üç dilde her modele sorar; geçerli cevap oranını, süreyi, beceri ve tekrar sayısını tablo yapar. Tablodaki sıra bu sonuçla kesinleşir.

### Uygulama durumu

| Madde | Durum |
|---|---|
| Onarıcı doğrulama | Uygulandı. 17 alt beceri gelince 17'si de kalıyor, bozuk olan tek başına atılıyor |
| Model hafızası | Uygulandı. Kotası dolan model bekleme süresince atlanıyor, süre her tekrarda uzuyor (en çok 1 saat) |
| Göreve göre sıra | Uygulandı (`AI_MAP`, `AI_EXPAND`, `AI_STUDY`, `AI_REVIEW`) |
| JSON şeması | Uygulandı. Model şemayı reddederse aynı model bir kez şemasız deneniyor |
| Süre ve tekrar | Uygulandı. Model başına 60, toplam 110 saniye; 5xx hatasında bir tekrar |
| Dallar arası tekrar | Uygulandı. Diğer dallardaki adlar modele gönderiliyor, kalan tekrar beceri panelinde "Başka dalda da var" diye görünüyor |
| Ölçüm komutu | `npm run ai:check` gerçek anahtarlarla çalıştırıldı, model sırası sonuca göre değişti |

Çalışan parçalara (harita ekleme, döngü kontrolü, istemler, arayüz) dokunulmaz.

## ENV

`.env` dosyasında hepsi hazır, yalnızca `GEMINI_API_KEY_1`–`_12` ve `GROQ_API_KEY` satırları boş. Birden çok Gemini anahtarı yazılırsa ilk geçerli olan kullanılır; sıradakine yalnızca anahtar reddedilince (401) geçilir, kota dolunca geçilmez. Bir model `AI_…` satırına yazılınca `GEMINI_MODEL` ya da `GROQ_MODEL` listesinde de bulunmalı.

## Gizlilik

Gemini'nin ücretsiz katmanında gönderilen içerik Google'ın ürünlerini geliştirmek için kullanılıyor. Ders programı için sorun değil; CV gibi kişisel belgeleri bu yolla gönderme.

## Kaynaklar

- Gemini: [modeller](https://aistudio.google.com/docs/models), [kapanış tarihleri](https://aistudio.google.com/docs/deprecations), [fiyatlar](https://aistudio.google.com/docs/pricing), [sınırlar](https://aistudio.google.com/docs/rate-limits), [düşünme](https://aistudio.google.com/docs/thinking), [sorun giderme](https://aistudio.google.com/docs/troubleshooting)
- [Google API Şartları](https://developers.google.com/terms)
- Groq: [modeller](https://console.groq.com/docs/models), [sınırlar](https://console.groq.com/docs/rate-limits), [şemalı çıktı](https://console.groq.com/docs/structured-outputs), [kapanışlar](https://console.groq.com/docs/deprecations)
- [OpenRouter sınırları](https://openrouter.ai/docs/api/reference/limits)
