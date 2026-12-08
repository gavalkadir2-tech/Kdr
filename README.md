# Sürü — Koyun Sürü Yönetimi

Mobil öncelikli, telefona kurulabilen (PWA) ve **internet olmadan çalışan** koyun sürü yönetimi uygulaması.
Tüm veriler cihazda (IndexedDB) saklanır. Bulut senkronizasyonu (Supabase) sonraki aşamada eklenecek.

## MVP kapsamı

- **Sürü kaydı (hayvan kartları):** küpe/kulak no, ad, cins, doğum tarihi ve yaş, cinsiyet, ana-baba, doğum ağırlığı,
  tartım geçmişi ve kilo değişimi, sağlık geçmişi, yavrular, durum (aktif / satıldı / öldü).
- **Aşı ve sağlık:** aşı, ilaç, tedavi ve veteriner ziyaretleri; toplu aşı (birden çok hayvana tek seferde);
  süt ve et **yasal bekleme süresi** bitiş tarihleri; tekrar/rapel hatırlatmaları; ilacı stoktan otomatik düşme.
- **Üreme:** aşım / suni tohumlama, gebelik kontrolü (aşımdan 40 gün sonra hatırlatma), tahmini kuzulama (147 gün),
  kuzulama kaydı (kuzular ana-baba bağlantısıyla otomatik hayvan kartı olur), yıllık **kuzulama takvimi**.
- **Yem ve stok:** yem, saman, ilaç ve malzeme; giriş/çıkış hareketleri; düşük stok uyarısı; stokun kaç gün yeteceği;
  sürünün ve koyun başına **günlük yem maliyeti**.
- **Hatırlatmalar:** panoda önümüzdeki 14 günün işleri; uygulama açıldığında tarayıcı bildirimi.
- **Yedekleme:** Ayarlar'dan JSON yedek alma ve geri yükleme.

İkinci aşama: bulut senkronizasyonu ve çoklu kullanıcı, SMS/push bildirim (uygulama kapalıyken), finans, mera rotasyonu,
PDF/Excel raporlar ve resmi bildirim formatları.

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
