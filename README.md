<a name="languages"></a>
<p align="center">
  <a href="#en"><img src="docs/images/button-en.svg" height="50" alt="English"></a>
  <a href="#az"><img src="docs/images/button-az.svg" height="50" alt="Azərbaycanca"></a>
  <a href="#tr"><img src="docs/images/button-tr.svg" height="50" alt="Türkçe"></a>
</p>

<a name="en"></a>

## English

<p align="center"><img src="docs/images/banner-en.svg" width="100%" alt="Skillexp"></p>

Name a subject or upload your course file. Skillexp draws a map whose branches unfold as you zoom in, shows what to do next and remembers what you have learned. It sends you out to study by yourself; it does not teach lessons.

<p align="center"><a href="https://skillexp.netlify.app/"><b>Open the app: skillexp.netlify.app</b></a></p>

<p align="center"><img src="docs/images/en/map.png" width="92%" alt="The map: what is done, what is next, what is still locked"><br><sub>The map: what is done, what is next, what is still locked</sub></p>

### <img src="docs/images/icons/play.svg" height="24" alt=""> How it works

<p align="center"><img src="docs/images/steps-en.svg" width="100%" alt="How it works"></p>

### <img src="docs/images/icons/star.svg" height="24" alt=""> What it can do

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/map.svg" width="44" alt=""><br><b>Skill maps</b><br>Any subject, branches inside branches. Double-click a skill to bring it to the centre. Five layouts.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/path.svg" width="44" alt=""><br><b>Learning path</b><br>The map as a road with stops, in an order that makes sense.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/streak.svg" width="44" alt=""><br><b>Daily streak</b><br>One small step counts for the day. No lives, no penalties.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/friends.svg" width="44" alt=""><br><b>Friends</b><br>See who learned today, how long everyone has kept going and what they learn. No leaderboard.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/share.svg" width="44" alt=""><br><b>Share a map</b><br>By link, as a file, or straight to a friend who accepts it.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/profile.svg" width="44" alt=""><br><b>Profile</b><br>CV, LinkedIn and portfolio links next to everything you have finished.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/growth.svg" width="44" alt=""><br><b>Growth</b><br>Skill wheel, XP, levels, crowns, badges and a plan for your exam date.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/languages.svg" width="44" alt=""><br><b>Three languages</b><br>Azerbaijani, English and Turkish. AI can translate a map into the others.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/file.svg" width="44" alt=""><br><b>Your course files</b><br>PDF, DOCX and TXT are read inside the browser.</td>
  </tr>
</table>

### <img src="docs/images/icons/map.svg" height="24" alt=""> A closer look

<table>
  <tr>
    <td width="50%"><img src="docs/images/en/friends.png" alt="Friends and the streak you share"><br><sub>Friends and the streak you share</sub></td>
    <td width="50%"><img src="docs/images/en/path.png" alt="The path"><br><sub>The path</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/en/profile.png" alt="Profile"><br><sub>Profile</sub></td>
    <td width="50%"><img src="docs/images/en/growth.png" alt="Growth"><br><sub>Growth</sub></td>
  </tr>
</table>

<p align="center"><b>On a phone</b><br><br><img src="docs/images/en/phone-today.png" width="30%" alt="On a phone"> <img src="docs/images/en/phone-map.png" width="30%" alt="On a phone"> <img src="docs/images/en/phone-path.png" width="30%" alt="On a phone"></p>

<sub>The people in the pictures are made up.</sub>

### <img src="docs/images/icons/file.svg" height="24" alt=""> Start on your computer

Needs Node.js 24.

```sh
npm install       # install
npm run build     # build the app
npm start         # open http://localhost:4870
```

On Windows you can also double-click <code>Skillexp.cmd</code>. For development use <code>npm run dev</code>.

### <img src="docs/images/icons/growth.svg" height="24" alt=""> AI is optional

Without a key you have five ready-made maps, topic lists from your files, and skills you add by hand. Signed in on the site, or with your own free key on your computer, AI draws maps, adds branches, writes tasks and translates.

| Provider | Free key |
|---|---|
| Google Gemini | https://aistudio.google.com/apikey |
| Groq | https://console.groq.com/keys |

On your computer, copy <code>.env.example</code> to <code>.env</code> and put the key there. On the website, add it once under Settings; it stays in your browser.

### <img src="docs/images/icons/friends.svg" height="24" alt=""> Accounts and friends

Everything works without an account and stays in your browser. Signing in, the same maps on every device, and friends need a free Supabase project. Until one is connected, the site says so on those pages. Setup, in Turkish: [docs/HESAP-KURULUMU.md](docs/HESAP-KURULUMU.md).

### <img src="docs/images/icons/lock.svg" height="24" alt=""> Under the hood

```mermaid
flowchart LR
  you(["You"]) --> app["<b>Skillexp</b><br/>Browser"]
  app <--> store[("Maps, progress, streak<br/>Works offline")]
  app -. "optional" .-> ai["AI provider<br/>on the site: just sign in"]
  app -. "optional" .-> cloud[("Supabase<br/>account, sync, friends")]
  classDef a fill:#8fa2ff,stroke:#5e6cb8,color:#10142a
  classDef b fill:#3fc78f,stroke:#28855e,color:#10142a
  classDef c fill:#f0c04c,stroke:#b0871f,color:#10142a
  classDef d fill:#f27bb2,stroke:#a85079,color:#10142a
  class app a
  class store b
  class ai c
  class cloud d
```

React, TypeScript, Vite, Tailwind CSS, zustand, zod, IndexedDB, Supabase.

Tests: `npm test` (rules, storage, languages, database), `npm run e2e` (Chrome, Android size, iPhone size, Firefox).

### <img src="docs/images/icons/languages.svg" height="24" alt=""> Documents

- [How the code is organised](docs/ARCHITECTURE.md)
- [How AI is asked, and what happens when it fails](docs/AI-ARCHITECTURE.md)
- [Storage and access rules](docs/DATABASE.md)
- [Security and privacy](docs/SECURITY.md)
- [Publishing](docs/DEPLOYMENT.md)
- [Testing](docs/TESTING.md)
- [User guide (Turkish)](docs/LEARNING-GUIDE.md)

Not there yet: reading scanned (photographed) PDFs and importing a CV or LinkedIn profile automatically. Built with AI assistance (Claude); product decisions are the author’s.

<p align="right"><a href="#languages">Back to the languages</a></p>

---

<a name="az"></a>

## Azərbaycanca

<p align="center"><img src="docs/images/banner-az.svg" width="100%" alt="Skillexp"></p>

Mövzunu yaz və ya dərs faylını yüklə. Skillexp yaxınlaşdıqca budaqları açılan bir xəritə çəkir, növbəti addımı göstərir və öyrəndiklərini yadda saxlayır. O səni müstəqil öyrənməyə yönəldir, özü dərs keçmir.

<p align="center"><a href="https://skillexp.netlify.app/"><b>Tətbiqi aç: skillexp.netlify.app</b></a></p>

<p align="center"><img src="docs/images/az/map.png" width="92%" alt="Xəritə: bitənlər, növbəti addım və hələ kilidli olanlar"><br><sub>Xəritə: bitənlər, növbəti addım və hələ kilidli olanlar</sub></p>

### <img src="docs/images/icons/play.svg" height="24" alt=""> Necə işləyir

<p align="center"><img src="docs/images/steps-az.svg" width="100%" alt="Necə işləyir"></p>

### <img src="docs/images/icons/star.svg" height="24" alt=""> Nələr edə bilir

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/map.svg" width="44" alt=""><br><b>Bacarıq xəritəsi</b><br>İstənilən mövzu, budaq içində budaq. Bacarığa iki dəfə klikləyəndə mərkəzə gəlir. Beş görünüş var.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/path.svg" width="44" alt=""><br><b>Öyrənmə yolu</b><br>Xəritə dayanacaqları olan yola çevrilir, ardıcıllığı da məntiqlidir.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/streak.svg" width="44" alt=""><br><b>Günlük seri</b><br>Bir kiçik addım o günü sayır. Can itirmək və cəza yoxdur.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/friends.svg" width="44" alt=""><br><b>Dostlar</b><br>Bu gün kim öyrənib, kim neçə gündür davam edir, nə öyrənir: hamısı görünür. Liderlər cədvəli yoxdur.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/share.svg" width="44" alt=""><br><b>Xəritəni paylaş</b><br>Keçidlə, faylla və ya birbaşa dostuna göndər, o da qəbul etsin.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/profile.svg" width="44" alt=""><br><b>Profil</b><br>CV, LinkedIn və portfolio keçidlərin bitirdiyin bacarıqlarla bir yerdə.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/growth.svg" width="44" alt=""><br><b>İnkişaf</b><br>Bacarıq çevrəsi, XP, səviyyələr, taclar, nişanlar və imtahan tarixinə görə plan.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/languages.svg" width="44" alt=""><br><b>Üç dil</b><br>Azərbaycan, ingilis və türk dilləri. Süni intellekt xəritəni başqa dilə çevirə bilir.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/file.svg" width="44" alt=""><br><b>Dərs faylların</b><br>PDF, DOCX və TXT brauzerin daxilində oxunur.</td>
  </tr>
</table>

### <img src="docs/images/icons/map.svg" height="24" alt=""> Yaxından bax

<table>
  <tr>
    <td width="50%"><img src="docs/images/az/friends.png" alt="Dostlar və ortaq seri"><br><sub>Dostlar və ortaq seri</sub></td>
    <td width="50%"><img src="docs/images/az/path.png" alt="Yol"><br><sub>Yol</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/az/profile.png" alt="Profil"><br><sub>Profil</sub></td>
    <td width="50%"><img src="docs/images/az/growth.png" alt="İnkişaf"><br><sub>İnkişaf</sub></td>
  </tr>
</table>

<p align="center"><b>Telefonda</b><br><br><img src="docs/images/az/phone-today.png" width="30%" alt="Telefonda"> <img src="docs/images/az/phone-map.png" width="30%" alt="Telefonda"> <img src="docs/images/az/phone-path.png" width="30%" alt="Telefonda"></p>

<sub>Şəkillərdəki şəxslər uydurmadır.</sub>

### <img src="docs/images/icons/file.svg" height="24" alt=""> Kompüterdə işə sal

Node.js 24 lazımdır.

```sh
npm install       # quraşdır
npm run build     # tətbiqi hazırla
npm start         # http://localhost:4870 ünvanını aç
```

Windows-da <code>Skillexp.cmd</code> faylına iki dəfə klikləmək də kifayətdir. Proqramlaşdırma üçün <code>npm run dev</code> istifadə et.

### <img src="docs/images/icons/growth.svg" height="24" alt=""> Süni intellekt istəyə bağlıdır

Açar olmadan beş hazır xəritə, fayllarından çıxan mövzu siyahıları və əl ilə əlavə etdiyin bacarıqlar var. Saytda daxil olanda, kompüterdə isə öz pulsuz açarınla süni intellekt xəritə çəkir, budaq əlavə edir, tapşırıq yazır və tərcümə edir.

| Xidmət | Pulsuz açar |
|---|---|
| Google Gemini | https://aistudio.google.com/apikey |
| Groq | https://console.groq.com/keys |

Kompüterdə <code>.env.example</code> faylını <code>.env</code> adı ilə kopyala və açarı ora yaz. Saytda isə açarı Parametrlər səhifəsində bir dəfə əlavə et; o, brauzerində qalır.

### <img src="docs/images/icons/friends.svg" height="24" alt=""> Hesab və dostlar

Hər şey hesabsız işləyir və brauzerində qalır. Hesaba daxil olmaq, xəritələri bütün cihazlarda görmək və dostlar üçün pulsuz Supabase layihəsi lazımdır. Layihə qoşulana qədər sayt bunu həmin səhifələrdə bildirir. Quraşdırma (türkcə): [docs/HESAP-KURULUMU.md](docs/HESAP-KURULUMU.md).

### <img src="docs/images/icons/lock.svg" height="24" alt=""> Daxili quruluş

```mermaid
flowchart LR
  you(["Sən"]) --> app["<b>Skillexp</b><br/>Brauzer"]
  app <--> store[("Xəritələr, irəliləyiş, seri<br/>İnternetsiz də işləyir")]
  app -. "istəyə bağlı" .-> ai["Süni intellekt<br/>saytda: sadəcə daxil ol"]
  app -. "istəyə bağlı" .-> cloud[("Supabase<br/>hesab, sinxronlaşma, dostlar")]
  classDef a fill:#8fa2ff,stroke:#5e6cb8,color:#10142a
  classDef b fill:#3fc78f,stroke:#28855e,color:#10142a
  classDef c fill:#f0c04c,stroke:#b0871f,color:#10142a
  classDef d fill:#f27bb2,stroke:#a85079,color:#10142a
  class app a
  class store b
  class ai c
  class cloud d
```

React, TypeScript, Vite, Tailwind CSS, zustand, zod, IndexedDB, Supabase.

Testlər: `npm test` (qaydalar, yaddaş, dillər, verilənlər bazası), `npm run e2e` (Chrome, Android ölçüsü, iPhone ölçüsü, Firefox).

### <img src="docs/images/icons/languages.svg" height="24" alt=""> Sənədlər

- [Kodun quruluşu (ingiliscə)](docs/ARCHITECTURE.md)
- [Süni intellektlə iş (ingiliscə)](docs/AI-ARCHITECTURE.md)
- [Yaddaş və giriş qaydaları (ingiliscə)](docs/DATABASE.md)
- [Təhlükəsizlik və məxfilik (ingiliscə)](docs/SECURITY.md)
- [Yayımlama (ingiliscə)](docs/DEPLOYMENT.md)
- [Testlər (ingiliscə)](docs/TESTING.md)
- [İstifadə təlimatı (türkcə)](docs/LEARNING-GUIDE.md)

Hələ yoxdur: skan edilmiş (şəkil kimi) PDF-lərin oxunması və CV və ya LinkedIn profilinin avtomatik idxalı. Süni intellektin (Claude) köməyi ilə hazırlanıb; məhsulla bağlı qərarları müəllif verib.

<p align="right"><a href="#languages">Dil seçiminə qayıt</a></p>

---

<a name="tr"></a>

## Türkçe

<p align="center"><img src="docs/images/banner-tr.svg" width="100%" alt="Skillexp"></p>

Bir konu yaz ya da ders dosyanı yükle. Skillexp, yaklaştıkça dalları açılan bir harita çizer, sırada ne olduğunu gösterir ve öğrendiklerini hatırlar. Seni kendi başına çalışmaya yönlendirir, ders anlatmaz.

<p align="center"><a href="https://skillexp.netlify.app/"><b>Uygulamayı aç: skillexp.netlify.app</b></a></p>

<p align="center"><img src="docs/images/tr/map.png" width="92%" alt="Harita: bitenler, sıradaki adım ve hâlâ kilitli olanlar"><br><sub>Harita: bitenler, sıradaki adım ve hâlâ kilitli olanlar</sub></p>

### <img src="docs/images/icons/play.svg" height="24" alt=""> Nasıl çalışır

<p align="center"><img src="docs/images/steps-tr.svg" width="100%" alt="Nasıl çalışır"></p>

### <img src="docs/images/icons/star.svg" height="24" alt=""> Neler yapabilir

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/map.svg" width="44" alt=""><br><b>Beceri haritası</b><br>Her konu, dal içinde dal. Beceriye çift tıklayınca merkeze gelir. Beş görünüm var.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/path.svg" width="44" alt=""><br><b>Öğrenme yolu</b><br>Harita, mantıklı bir sırayla durakları olan bir yola dönüşür.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/streak.svg" width="44" alt=""><br><b>Günlük seri</b><br>Küçük bir adım o günü sayar. Can ve ceza yok.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/friends.svg" width="44" alt=""><br><b>Arkadaşlar</b><br>Bugün kim öğrendi, kim kaç gündür devam ediyor, ne öğreniyor, hepsi görünür. Liderlik tablosu yok.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/share.svg" width="44" alt=""><br><b>Harita paylaş</b><br>Bağlantıyla, dosyayla ya da doğrudan arkadaşına gönder, o da kabul etsin.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/profile.svg" width="44" alt=""><br><b>Profil</b><br>CV, LinkedIn ve portfolyo bağlantıların, bitirdiğin becerilerle bir arada.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/icons/growth.svg" width="44" alt=""><br><b>Gelişim</b><br>Beceri çemberi, XP, seviyeler, taçlar, rozetler ve sınav tarihine göre plan.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/languages.svg" width="44" alt=""><br><b>Üç dil</b><br>Azerbaycanca, İngilizce ve Türkçe. AI haritayı öteki dillere çevirebilir.</td>
    <td width="33%" valign="top"><img src="docs/images/icons/file.svg" width="44" alt=""><br><b>Ders dosyaların</b><br>PDF, DOCX ve TXT tarayıcının içinde okunur.</td>
  </tr>
</table>

### <img src="docs/images/icons/map.svg" height="24" alt=""> Yakından bak

<table>
  <tr>
    <td width="50%"><img src="docs/images/tr/friends.png" alt="Arkadaşlar ve ortak seri"><br><sub>Arkadaşlar ve ortak seri</sub></td>
    <td width="50%"><img src="docs/images/tr/path.png" alt="Yol"><br><sub>Yol</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/tr/profile.png" alt="Profil"><br><sub>Profil</sub></td>
    <td width="50%"><img src="docs/images/tr/growth.png" alt="Gelişim"><br><sub>Gelişim</sub></td>
  </tr>
</table>

<p align="center"><b>Telefonda</b><br><br><img src="docs/images/tr/phone-today.png" width="30%" alt="Telefonda"> <img src="docs/images/tr/phone-map.png" width="30%" alt="Telefonda"> <img src="docs/images/tr/phone-path.png" width="30%" alt="Telefonda"></p>

<sub>Görüntülerdeki kişiler uydurmadır.</sub>

### <img src="docs/images/icons/file.svg" height="24" alt=""> Bilgisayarında başlat

Node.js 24 gerekir.

```sh
npm install       # kur
npm run build     # uygulamayı derle
npm start         # http://localhost:4870 adresini aç
```

Windows'ta <code>Skillexp.cmd</code> dosyasına çift tıklaman da yeter. Geliştirme için <code>npm run dev</code> kullan.

### <img src="docs/images/icons/growth.svg" height="24" alt=""> AI isteğe bağlı

Anahtar olmadan beş hazır harita, dosyalarından çıkan konu listeleri ve elle eklediğin beceriler var. Sitede giriş yapınca, bilgisayarda kendi ücretsiz anahtarınla AI harita çizer, dal ekler, görev yazar ve çeviri yapar.

| Hizmet | Ücretsiz anahtar |
|---|---|
| Google Gemini | https://aistudio.google.com/apikey |
| Groq | https://console.groq.com/keys |

Bilgisayarında <code>.env.example</code> dosyasını <code>.env</code> adıyla kopyala ve anahtarı oraya yaz. Sitede ise Ayarlar sayfasında bir kez ekle; tarayıcında kalır.

### <img src="docs/images/icons/friends.svg" height="24" alt=""> Hesap ve arkadaşlar

Her şey hesapsız çalışır ve tarayıcında kalır. Giriş yapmak, haritaları her cihazda görmek ve arkadaşlar için ücretsiz bir Supabase projesi gerekir. Proje bağlanana kadar site bunu o sayfalarda söyler. Kurulum: [docs/HESAP-KURULUMU.md](docs/HESAP-KURULUMU.md).

### <img src="docs/images/icons/lock.svg" height="24" alt=""> İç yapısı

```mermaid
flowchart LR
  you(["Sen"]) --> app["<b>Skillexp</b><br/>Tarayıcı"]
  app <--> store[("Haritalar, ilerleme, seri<br/>İnternetsiz de çalışır")]
  app -. "isteğe bağlı" .-> ai["AI hizmeti<br/>sitede: giriş yapman yeter"]
  app -. "isteğe bağlı" .-> cloud[("Supabase<br/>hesap, eşitleme, arkadaşlar")]
  classDef a fill:#8fa2ff,stroke:#5e6cb8,color:#10142a
  classDef b fill:#3fc78f,stroke:#28855e,color:#10142a
  classDef c fill:#f0c04c,stroke:#b0871f,color:#10142a
  classDef d fill:#f27bb2,stroke:#a85079,color:#10142a
  class app a
  class store b
  class ai c
  class cloud d
```

React, TypeScript, Vite, Tailwind CSS, zustand, zod, IndexedDB, Supabase.

Testler: `npm test` (kurallar, kayıt, diller, veritabanı), `npm run e2e` (Chrome, Android boyutu, iPhone boyutu, Firefox).

### <img src="docs/images/icons/languages.svg" height="24" alt=""> Belgeler

- [Kodun düzeni (İngilizce)](docs/ARCHITECTURE.md)
- [AI nasıl sorulur, hata verince ne olur (İngilizce)](docs/AI-ARCHITECTURE.md)
- [Kayıt ve erişim kuralları (İngilizce)](docs/DATABASE.md)
- [Güvenlik ve gizlilik (İngilizce)](docs/SECURITY.md)
- [Yayınlama (İngilizce)](docs/DEPLOYMENT.md)
- [Testler (İngilizce)](docs/TESTING.md)
- [Kullanım rehberi](docs/LEARNING-GUIDE.md)

Henüz yok: taranmış (fotoğraf gibi) PDF okuma ve CV ya da LinkedIn profilini kendiliğinden içe aktarma. AI (Claude) yardımıyla yapıldı; ürün kararları yazara ait.

<p align="right"><a href="#languages">Dil seçimine dön</a></p>
