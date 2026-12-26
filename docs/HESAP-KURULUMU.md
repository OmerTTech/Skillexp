# Hesap ve arkadaşlık kurulumu

Giriş, bulut kaydı ve Arkadaşlar bölümü bu kurulumdan sonra açılır. Bir kez yapılır. Kurulmadan da site çalışır: haritalar tarayıcıda kalır, harita bağlantıyla veya dosyayla paylaşılır.

Sırayla git. Anahtarları sohbete yazma.

Aşağıda sitenin adresi `https://skillexp.netlify.app/` olarak geçiyor. Netlify'da başka ad aldıysan her yerde onu yaz.

## 1. Supabase projesi

1. https://supabase.com adresinde hesap aç, **New project** de. Bölge olarak Avrupa'yı seç (ör. Frankfurt).
2. Proje açılınca sol menüden **SQL Editor** sayfasına gir.
3. `supabase/migrations/20261227000000_accounts.sql` dosyasının tamamını yapıştır, **Run** de.
4. Aynısını `supabase/migrations/20261227010000_friends.sql` için yap. Sıra önemli: önce accounts, sonra friends.

## 2. Google ile giriş

1. Supabase'de **Authentication > Sign In / Providers > Google** sayfasını aç. Oradaki **Callback URL**'yi kopyala. `https://<proje>.supabase.co/auth/v1/callback` biçimindedir.
2. https://console.cloud.google.com/projectcreate adresinde yeni bir proje aç, adı `Skillexp` olsun. Sonra sayfanın üstündeki proje seçiciden **Skillexp**'i seç. AI Studio'nun kendiliğinden açtığı projeyi kullanma: orada giriş ayarlarına iznin olmayabilir ("Missing permissions", "Express mode trial has ended").
   https://console.cloud.google.com/auth/clients/create adresini aç. İlk seferde uygulama adını, e-postanı ve **External** seçeneğini sorar. Sonra **Web application** seç.
3. **Authorized JavaScript origins**: `https://skillexp.netlify.app` ve `http://localhost:4870` (sonlarında `/` yok).
4. **Authorized redirect URIs**: 1. adımda kopyaladığın adres.
5. Çıkan **Client ID** ve **Client secret** değerlerini Supabase'deki Google sayfasına yapıştır, aç ve kaydet.
6. Google tarafında **Audience** sayfasında kullanıcı türü **External**, durum **In production** olmalı. Yoksa yalnızca eklediğin test kullanıcıları girebilir.

### Google olmazsa: GitHub ile giriş

Google Cloud gerekmez. İkisini birden de açabilirsin.

1. https://github.com/settings/applications/new adresini aç. **Application name**: `Skillexp`, **Homepage URL**: `https://skillexp.netlify.app/`, **Authorization callback URL**: `https://<proje>.supabase.co/auth/v1/callback`.
2. **Register application**, sonra **Generate a new client secret** de.
3. Client ID ve secret değerlerini Supabase'de **Sign In / Providers > GitHub** sayfasına yapıştır, aç ve kaydet.

## 3. Dönüş adresleri

Supabase'de **Authentication > URL Configuration**:

- **Site URL**: `https://skillexp.netlify.app/`
- **Redirect URLs**: `https://skillexp.netlify.app/`, `https://omerttech.github.io/skillexp/` ve `http://localhost:4870/`. Sondaki `/` dahil tam aynı olmalı.

## 4. E-posta ve şifre ile giriş

**Authentication > Sign In / Providers** sayfasındaki listede **Email** satırını aç: **Enable email provider** ve **Enable magic links and email OTP** açık (ikincisi "Şifreni mi unuttun?" için), **Secure password change** ve **Require current password when updating** kapalı, **Minimum password length** `8`. Ötekilere dokunma.

**Confirm email** o pencerede değil, aynı sayfanın üst kısmındaki **User Signups** bölümündedir. Davranışı o belirler:

| Confirm email | Hesap açarken | Kaç kişi girebilir |
|---|---|---|
| **Kapalı** (başlangıç için) | E-posta gitmez, kişi hemen girer | Posta sınırı yok |
| **Açık** (posta hesabı bağladıktan sonra) | Bir kez kod gider, sonraki girişlerde gitmez | Posta hesabının sınırı kadar yeni üye |

Kapalıyken iki eksik vardır:

- Kimse adresin sahibi olduğunu kanıtlamaz. Biri başkasının adresiyle hesap açabilir; adresin asıl sahibi sonra GitHub veya Google ile girerse Supabase ikisini aynı hesapta birleştirebilir ve şifreyi koyan kişi o hesaba girebilir.
- "Şifreni mi unuttun?" yalnızca senin Supabase ekibindeki adreslere kod gönderir.

Site büyümeden önce bir posta hesabı bağla ve **Confirm email** ayarını aç:

1. Bu iş için **ayrı bir Gmail hesabı** aç. Gönderen adresi herkes görür.
2. İki adımlı doğrulamayı aç, sonra https://myaccount.google.com/apppasswords adresinde bir uygulama şifresi üret.
3. https://supabase.com/dashboard/project/_/auth/smtp sayfasında **custom SMTP** seçeneğini aç: Host `smtp.gmail.com`, Port `465`, Username tam Gmail adresi, Password uygulama şifresi, Sender email aynı adres, Sender name `Skillexp`. Bu şifreyi yalnızca Supabase'e yaz.
4. https://supabase.com/dashboard/project/_/auth/templates sayfasında **Magic link or OTP** ve **Confirm sign up** şablonlarının ikisine de şunu koy (uygulama e-postadaki kodu ister):

```html
<h2>Skillexp</h2>
<p>Kod / Code: <strong style="font-size:24px">{{ .Token }}</strong></p>
```

Kendi posta hesabını bağlayınca başlangıç sınırı saatte 30 e-postadır, **Authentication > Rate Limits** sayfasından yükseltilir. Kendi alan adın olunca Gmail yerine Resend veya Brevo gibi bir servis daha uygundur.

## 5. Adres ve anahtar

Supabase'de **Settings > API Keys**. Bu iki değeri iki yere yaz: bilgisayardaki `.env` dosyasına ve Netlify'da **Project configuration > Environment variables** sayfasına. Netlify'a yalnızca bu ikisini ekle ve **Contains secret values** kutusunu işaretleme; ikisi de herkese açık değerlerdir. `.env` dosyasının tamamını yükleme: AI anahtarları orada işe yaramaz ve derleme "Secrets scanning found secrets in build" hatasıyla durur.

```
VITE_SUPABASE_URL=https://<proje>.supabase.co
VITE_SUPABASE_KEY=sb_publishable_...
```

`sb_publishable_` ile başlayan anahtar herkese açık olabilir, verileri veritabanı kuralları korur. `sb_secret_` ile başlayanı **asla** yazma. Yazarsan derleme bilerek durur.

## 6. Yayınla

Netlify'da **Deploys > Trigger deploy > Deploy project** de. Değişkenler yalnızca yeni derlemede siteye girer.

Sonra iki farklı hesapla dene: ikisi de Arkadaşlar sayfasında kullanıcı adı seçsin, biri istek göndersin, öteki kabul etsin.

## Bilmen gerekenler

- Ücretsiz Supabase projesi yaklaşık bir hafta az kullanılırsa duraklar. Haritalar tarayıcıda durduğu için uygulama çalışır, ama giriş ve arkadaşlar, projeyi panelden yeniden başlatana kadar çalışmaz.
- Arkadaşların şunları görür: adın, tanıtım yazın, bağlantıların, seviyen, serin, son bir yılda hangi günler öğrendiğin, harita adların ve yüzdeleri, bitirdiğin ve son öğrendiğin beceriler, rozetlerin. Notların, kanıtların ve hedefin gönderilmez. Bir haritayı profil düzenlerken gizleyebilirsin.
- Profilini "herkese açık" yapmadıkça yalnızca kabul ettiğin arkadaşlar görür.
