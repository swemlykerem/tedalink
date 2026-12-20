# Tedalink

**Canlı demo:** https://tedalink.vercel.app (giriş sayfasındaki "Örnek hesapla dene" ile şifresiz girilir)

Orta ölçekli üreticiler için tedarikçi portalı. Tedarikçileri şirketin kendi teslimat
kayıtlarından ölçer; bir tedarikçi geciktiğinde saniyeler içinde alternatif tedarikçi önerir: hangi
tedarikçiden şimdi sipariş verilmeli, malzeme ne zaman gelir (aralıkla), toplam maliyet ne
olur ve kaç liralık hat duruşu önlenir.

> Tedarikçin geciktiğinde saatlerce telefon yerine, saniyeler içinde alternatif tedarikçi.

Demodaki örnek alıcı Bursa'da bir tekstil üreticisidir (Nilüfer Tekstil A.Ş.); ürün sektörden
bağımsızdır. İlk pilot hedefimiz otomotiv yan sanayi.

## Neler var

- **Risk merkezi:** açık siparişleri stok ve üretim planıyla karşılaştırır, hattın ne zaman
  duracağını ve beklemenin TL cinsinden bedelini gösterir.
- **Tedarik Asistanı:** "23 Aralık'a kadar 2.000 oluklu koli lazım" gibi bir cümleyi okur,
  adayları beklenen toplam maliyete göre sıralar (malzeme + nakliye + beklenen duruş).
  Varış tarihi geçmiş teslimatlardan, nakliye güncel yakıt, köprü/otoyol, şoför ve araç
  giderlerinden hesaplanır; her kartta "Nasıl hesaplandı?" dökümü vardır.
- **Tedarikçi puanları:** yalnızca ölçülen teslimattan; az veriyle yüksek puan çıkmasın diye
  önsel değere doğru çekilir, teslimat sayısı her zaman gösterilir. Tedarikçi yanlış bir
  kayda itiraz edebilir; alıcı kabul ederse puan düzelir.
- **Talepten teslime:** tedarikçi talebi fiyatıyla onaylar, alıcı tek tıkla sipariş verir;
  tedarikçi aşamaları (üretimde, kalite kontrol, paketlendi, yolda) günceller, alıcı teslim
  alır. Her adım bildirim olarak düşer.
- **Kazanım ekranı:** verilen alternatif siparişlerle önlenen tahmini duruş, yanıt süresi ve
  zamanında teslim oranı.
- **Sertifikalar ve güven:** tedarikçi ISO 9001, GOTS, FSC gibi sertifikalarını ve
  firma profilini ekler; alıcı geçerlilik ve doğrulama durumunu görür.
- ERP'den (CSV/XLSX) geçmiş teslimat içe aktarma.

## Yapay zekânın rolü

Bütün rakamlar ve sıralama şeffaf kurallarla, ölçülen veriden hesaplanır. Claude (Haiku 5.5)
yalnızca iki iş yapar: kullanıcının cümlesini yapılandırılmış bir talebe çevirir ve hesaplanan
öneriyi Türkçe açıklar. Modele gitmeden önce e-posta ve telefon numaraları maskelenir,
tedarikçiler kod olarak gönderilir. API'ye ulaşılamazsa uygulama kural tabanlı okuma ve
şablon açıklamayla çalışmaya devam eder. Harcama, kullanıcı ve dağıtım başına bir sınırla
veritabanında tutulur.

## Teknik

Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, PostgreSQL + Drizzle
ORM (yerelde gömülü PGlite), Better Auth, Anthropic SDK, Vitest. İş mantığı `src/domain/`
altında saf ve deterministik TypeScript; sayfalar veriyi yalnızca `src/app/api/` altındaki
route handler'lardan alır.

## Çalıştırma

```
npm ci
npm run dev        # http://localhost:3000, gömülü veritabanı örnek verilerle kendini kurar
npm run check      # typecheck, lint ve tüm testler
```

Yapay zekâ açıklamaları için `.env.example` dosyasını `.env.local` olarak kopyalayıp
`ANTHROPIC_API_KEY` ekleyin; anahtar olmadan uygulama kurallar ve şablonlarla çalışır.

`data/` altındaki bütün şirket, kişi ve rakamlar uydurmadır.

## Dağıtım

Vercel (Frankfurt) ve Neon PostgreSQL. Ortam değişkenleri: `DATABASE_URL`, `BETTER_AUTH_URL`,
`BETTER_AUTH_SECRET`, `DEMO_ENABLED=true`, `ANTHROPIC_API_KEY`. Her dağıtım önce
`npm run db:seed` (migration ve örnek verileri sıfırlama), sonra `next build` çalıştırır.
