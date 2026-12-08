# Sürü — Koyun Sürü Yönetimi

Mobil öncelikli, telefona kurulabilen (PWA) ve **internet olmadan çalışan** koyun sürü yönetimi uygulaması.
Tüm veriler cihazda (IndexedDB) saklanır. Bulut senkronizasyonu (Supabase) sonraki aşamada eklenecek.

## Özellikler

- **Sürü kaydı:** küpe/kulak no, ad, cins, yaş, cinsiyet, ana-baba, doğum ağırlığı, tartımlar, sağlık geçmişi, yavrular, grup, durum.
- **Aşı ve sağlık:** aşı, ilaç, tedavi, veteriner; toplu aşı (gruba da); süt/et **yasal bekleme süresi** bitişleri; tekrar hatırlatmaları; ilacı stoktan düşme.
- **Üreme:** aşım/tohumlama, gebelik kontrolü (40. gün), tahmini kuzulama (147 gün), kuzulama kaydı, yıllık **kuzulama takvimi**, **akrabalı yetiştirme uyarısı**, kızgınlık takibi (17 gün).
- **Yem ve stok:** giriş/çıkış, alım tutarı, düşük stok uyarısı, kaç gün yeteceği, sürü ve koyun başı **günlük yem maliyeti**.
- **Mera:** otlaklar, sürüyü taşıma, otlatılan/dinlenen/hazır durumu, dinlenme süresi, süresi dolan otlatma uyarısı.
- **Finans:** gelir-gider, hayvan alış/satış, kategori ve aylık özet, **koyun başı maliyet ve kâr**.
- **Raporlar:** envanter, hayvan hareketleri (TÜRKVET girişi için), ilaç kayıt defteri, kuzulama, gelir-gider, stok; **Excel** ve **yazdır/PDF**.
- **Sahada hız:** küpe no ya da son haneleriyle bulma, kamerayla barkod/QR okutma, RFID okuyucu uyumu, **toplu tartım**, sesle not.
- **Verim:** gebelik oranı, doğum başı kuzu, ikiz oranı, kuzu yaşama oranı, kuzu günlük artışı ve 90 gün düzeltilmiş ağırlık, koyun sıralaması, süt verimi.
- **Gruplar:** gebeler, sağmallar, toklular vb.; gruba toplu aşı, mera otlatması.
- **Bulut ve paylaşım:** e-posta ile giriş, çiftlik oluşturma, davet koduyla çobanın telefonunu bağlama, otomatik eşitleme (internet gelince).
- **Bildirim:** uygulama açıkken anlık; buluta bağlıyken her sabah 07:00'de telefona push bildirimi (uygulama kapalı olsa da).

## Bulut (Supabase)

- Proje: `suru` (eu-central-1). Şema `supabase/migrations/` altında.
- Tüm uygulama tabloları tek bir `records` tablosunda (tbl + id + jsonb) eşitlenir; erişim RLS ile çiftlik üyeleriyle sınırlı.
- `supabase/functions/reminders`: sabah bildirimi gönderen edge fonksiyonu, `pg_cron` ile 04:00 UTC'de çalışır.
  Ortak hesaplama dosyaları `npm run copy-shared` ile `src/lib`'den kopyalanır.
- Yayın adresi belli olunca Supabase panelinde **Authentication → URL Configuration → Site URL** bu adrese ayarlanmalı (e-posta onay bağlantısı oraya döner).

## Yayın

`main`'e her birleştirmede `.github/workflows/pages.yml` uygulamayı GitHub Pages'e yayınlar.
Bir kerelik: repo **Settings → Pages → Source: GitHub Actions** seçilmeli.

## Geliştirme

```bash
npm install
npm run dev      # geliştirme sunucusu
npm test         # hesaplama mantığı testleri (vitest)
npm run build    # üretim derlemesi (dist/), service worker dahil
npm run preview  # derlenmiş sürümü yerelde aç
```

`dist/` klasörü herhangi bir statik barındırmaya (Netlify, Vercel, Cloudflare Pages, GitHub Pages) olduğu gibi yüklenebilir.
Göreli yollar ve hash tabanlı yönlendirme kullanıldığı için alt klasörde de çalışır.

## Yapı

- `src/lib/types.ts` — veri modeli (her kayıtta UUID ve `updatedAt`; senkronizasyona hazır)
- `src/lib/db.ts` — Dexie (IndexedDB) veritabanı, yedekleme, stok hareketleri
- `src/lib/logic.ts` — tarih, bekleme süresi, kuzulama, hatırlatma ve yem maliyeti hesapları (+ `logic.test.ts`)
- `src/pages/` — Pano, Sürü, Hayvan kartı, Sağlık, Üreme, Stok, Ayarlar
- `src/components/` — formlar ve ortak arayüz parçaları

> Not: Gebelik süresi ırka göre 144–152 gün arasında değişir; uygulama ortalama 147 gün kullanır.
> Yasal bekleme sürelerini her zaman ilacın prospektüsünden veya veterinerinizden alın.
