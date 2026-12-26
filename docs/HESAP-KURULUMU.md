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
- **Redirect URLs**: `https://skillexp.netlify.app/` ve `http://localhost:4870/`. Sondaki `/` dahil tam aynı olmalı.

## 4. E-posta girişini kapat

**Authentication > Sign In / Providers > Email** kapalı olsun. Uygulama yalnızca Google (açarsan GitHub) girişini kullanır.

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
