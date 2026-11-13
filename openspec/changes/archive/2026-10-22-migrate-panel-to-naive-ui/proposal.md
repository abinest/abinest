# Proposal

## Why

Panel arayüzü shadcn-vue kopyaları ve Tailwind utility sınıfları üzerine kurulu. Her ekran düzinelerce sınıf ve parçalı primitive istiyor; kabuk hâlâ küçükken bu katman yayılıyor. Bileşenler Naive UI'nin varsayılan açık/koyu temasıyla gelsin, stil ve form kütüphaneleri panelden çıksın.

## What Changes

- Panel görsel sistemi Naive UI olur. Kabuk, auth ekranları, dashboard ve admin kullanıcı ekranları Naive bileşenleriyle yeniden kurulur.
- **BREAKING:** Panelden shadcn-vue, Reka UI, Tailwind, vue-sonner ve vee-validate kalkar. Şablonlarda utility veya özel görsel sınıf kalmaz. Tema, Naive'in varsayılan açık/koyu temasıdır.
- Açık/koyu seçim mevcut `theme.store` ile kalır (`localStorage` ve sistem tercihi). Koyu mod `.dark` sınıfı yerine provider temasına yazılır.
- Login, register ve kullanıcı düzenleme formları paylaşılan Zod sözleşmesini çalıştırır. Alan hataları locale metnidir. API hataları mevcut `errors.<ErrorCode>` çevirisiyle mesaj olarak gösterilir.
- Dar ekranda gezinme çekmece olur, geniş ekranda yan menü. Admin kullanıcı menüsü, liste/detay ve `USER_LAST_ADMIN` çevirisi aynı davranışı korur.
- `ARCHITECTURE.md`, `README.md` ve panel kuralı panel UI satırını Naive olarak günceller. Landing uygulaması repoda yoktur; mimari, ileride gelecek landing'i de aynı Naive dili olarak yazar.

## Capabilities

### New Capabilities

- `panel-shell`: Panel kabuğu, açık/koyu tema, auth ve düzenleme formlarının sözleşme doğrulaması, ve Naive UI dışında stil katmanı bırakılmaması.

### Modified Capabilities

- Yok. `admin-users` panelde admin'e özel liste, detay ve çevrilmiş `USER_LAST_ADMIN` mesajını tanımlar; bu gereksinimler değişmez. `runtime-seed` API açılışıdır.

## Impact

- `apps/panel`: `src/components/ui`, `ComboboxSelect`, `components.json`, Tailwind token'lı `style.css`, `cn()` ve `.dark` sınıfı kalkar. Layout, view'lar, `theme.store` ve `useErrorToast` Naive'e bağlanır. `package.json` bağımlılıkları değişir.
- `@abinest/contracts` şemaları form doğrulamasının kaynağı olarak kalır; yeni şema gerekmez.
- API, Bruno ve Prisma değişmez.
- Dokümantasyon ve `.cursor/rules/panel.mdc` panel UI kararını Naive olarak yazar.
