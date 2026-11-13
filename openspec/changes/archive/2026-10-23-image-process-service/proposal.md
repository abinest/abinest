# Proposal

## Why

Dosya yükleme primitive'i orijinal baytları saklar; avatar, mesaj eki ve benzeri tüketiciler henüz boyut/format varyantı üretemez. Her tüketicinin kendi resize yolunu açması yerine, ortak bir CPU transform servisi şimdi kilitlenirse sonraki wrapper'lar aynı katalogdan profil seçer.

## What Changes

- Nest API'ye HTTP ucu olmayan `ImageProcessModule` / `ImageProcessService` eklenir: `Buffer` + named profil listesi alır, her profil için encode edilmiş varyant buffer'ı döner.
- Servis içinde sabit katalog: `thumb` (64×64 cover webp), `sm` (256×256 cover webp), `md` (800w inside webp), `lg` (1600w inside webp); kalite 80; büyütme yok; animasyonlu girdide yalnız ilk kare.
- Bilinmeyen / boş / yinelenen profil → `VALIDATION_FAILED`. Decode/encode başarısız → `IMAGE_PROCESS_FAILED`.
- `sharp` bağımlılığı eklenir. File, Storage, Prisma, BullMQ, Bruno, panel ekranı ve upload hook bu change'in dışındadır.
- Veritabanı / migration yok.

## Capabilities

### New Capabilities

- `image-process`: Named profil listesiyle senkron image transform; katalog, girdi doğrulama, çıktı şekli ve hata kodları. HTTP ve kalıcı varyant yok.

### Modified Capabilities

- _(yok)_ `files` ve storage gereksinimleri değişmez; bu change onları çağırmaz.

## Impact

- `@abinest/contracts`: `IMAGE_PROCESS_FAILED` (varsayılan status 422); panel i18n anahtarı tutarlılık için.
- `apps/api`: `src/image-process/` (module + service + profiles + birim testleri); `AppModule` import; `sharp` dependency.
- `apps/panel`: yalnız yeni error code i18n; UI yok.
- Docker: sharp kendi libvips binary'sini taşır; runner'da ek apt paketi yalnız gerekirse (design notu).
- File upload, room messages, composer değişmez.
