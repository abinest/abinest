# Design

## Context

Panel Vite + Vue 3 SPA'dır. Görünüm `src/components/ui` altındaki shadcn-vue kopyaları, `reka-ui`, Tailwind v4 (`@tailwindcss/vite`, `src/style.css` oklch token'ları) ve `class="..."` utility'leriyle gelir. `index.html` kökünde `h-full` vardır. `theme.store` tercihi `localStorage` anahtarı `abinest.theme` ile saklar ve `<html class="dark">` yazar. Login ve register `vee-validate` + `toTypedSchema` kullanır. Kullanıcı detayı isim ve rolü elle kontrol eder. Liste `useInfiniteQuery` ile imleçli "daha fazla" yükler. Hatalar `useErrorToast` içinde `vue-sonner` ile `errors.<ErrorCode>` çevirisine gider. `src/lib/utils.ts` yalnızca `cn()` içerir. Bkz. proposal.md ve `specs/panel-shell/spec.md`.

## Goals / Non-Goals

**Goals:**

- Panelde tek UI bağımlılığı `naive-ui` olsun; bileşenler isimli import ile gelsin.
- Kabuk, form, tablo ve mesaj spec'teki davranışları Naive prop'larıyla karşılasın.
- Zod sözleşmesi formun doğrulama kaynağı kalsın; ekranda locale metni görünsün.

**Non-Goals:**

- `themeOverrides`, Geist veya shadcn paletini yeniden kurmak.
- Landing uygulamasını (`apps/web`) bu değişiklikle oluşturmak.
- Sözleşme, API, Prisma veya Bruno değiştirmek.
- Listeyi sayfa numaralı remote tabloya çevirmek.
- `unplugin-auto-import` / `unplugin-vue-components` eklemek.

## Decisions

### İsimli `naive-ui` importu

Bileşenler `import { NButton, darkTheme } from "naive-ui"` ile gelir. `app.use` ile tüm kütüphane kaydedilmez. Repo import sırası ve açık bağımlılık böyle kalır.

Alternatif: auto-import eklentisi. Şablonlarda bileşen kaynağı gizlenir ve ESLint import düzeniyle çelişir.

### Tema ve locale provider'da

`App.vue` ağacı `NConfigProvider` ve onun içinde `NMessageProvider` ile sarılır. `theme` değeri `theme.store` koyu iken `darkTheme`, açık iken boştur. Override nesnesi yoktur. `locale` ve `date-locale`, vue-i18n dili `tr` ise Naive'in `trTR` / `dateTrTR` çifti, aksi halde `enUS` / `dateEnUS` olur. `theme.store` `localStorage` ve `prefers-color-scheme` okumaya devam eder; `documentElement.classList` yazmayı bırakır.

Alternatif: `.dark` sınıfını da tutmak. Tailwind kalkınca sınıfın bağlandığı token kalmaz.

### Yükseklik reseti, sınıf yok

`src/style.css` yalnızca `html, body, #app { height: 100%; margin: 0; }` olur. Tailwind, Geist ve `@layer` kalkar. `index.html` içindeki `h-full` sınıfları silinir. `vite.config.ts` içinden `@tailwindcss/vite` çıkar. Şablonlarda görsel `class` kalmaz. Sayfa ölçüsü `n-layout-content` `content-style` nesnesi veya `n-space` / `n-flex` prop'u ile verilir. Lucide ikonları `size` prop'u alır.

Alternatif: layout için Tailwind'i bırakmak. Kullanıcı utility ve özel sınıfların da kalkmasını istedi.

### Kabuk: sider ve drawer

`@vueuse/core` `useMediaQuery("(min-width: 1024px)")` geniş eşiği okur. Genişte `n-layout` `has-sider` ve `n-layout-sider` içinde `n-menu`. Darda sider yoktur; topbar düğmesi aynı menü seçeneklerini `n-drawer` içinde açar, gezinince veya dışarı tıklayınca kapanır. Menü seçenekleri bugünkü gibi dashboard ve, oturum `ADMIN` ise, users olur. Hesap menüsü `n-dropdown`, dil `n-button-group`, tema `n-button` quaternary olur.

Alternatif: `n-layout-sider` `collapsed` ile daraltmak. Spec overlay ve kapanan gezinme ister; collapse ikon şeridi bırakır.

### Form kuralı Zod'u çağırır, metni i18n verir

`src/composables/useZodForm.ts` bir Zod şemasından `n-form` `rules` üretir. Alan kuralı ilgili şema parçasını `safeParse` eder. Başarısızlıkta `Error` mesajı `t("validation.<field>")` olur. `issue.message` ekrana yazılmaz. Login `loginSchema`, register `registerSchema` kullanır. Kullanıcı düzenlemede boş isim gönderilmeden önce `null` yapılır; alan kuralı boş ismi kabul eder, 120 karakter üstünü `validation.name` ile reddeder. Gönderim `n-form` validate geçtikten sonra parse edilmiş gövdeyi yollar. `vee-validate` ve `@vee-validate/zod` kalkar.

Yeni anahtarlar `en.ts` ve `tr.ts` içinde `validation.email`, `validation.password`, `validation.name` olur. Mevcut `errors.*` anahtarları durur.

Alternatif: Naive'in hazır `required` kuralları. Metin İngilizce kalır ve sözleşme ile ikinci bir kural seti oluşur.

### Liste tablosu imleçli kalır

`n-data-table` birikmiş sayfaları gösterir. Sayfalama prop'u yoktur. `hasMore` iken altta "daha fazla" `n-button` bir sonraki imleci ister. Rol filtresi ve detaydaki rol `n-select` olur. `ComboboxSelect` ve `src/components/ui` silinir.

Alternatif: `n-data-table` remote pagination. API imleç zarfı kullanır; sayfa numarası sözleşmeyi değiştirir.

### Mesaj, mevcut hata kodu çevirisini kullanır

`useErrorToast` `toast.error` yerine `useMessage().error` çağırır. Metin bugünkü gibi başlık `common.error` ve açıklama `errors.<code>` kalır. `useMessage` yalnızca `NMessageProvider` altındaki setup'ta çağrılır; view'lar zaten böyle kullanır.

### Dokümantasyon

`ARCHITECTURE.md` panel UI satırı, karar maddesi ve karar günlüğü Naive UI + varsayılan tema olur. Landing satırı, uygulama henüz yokken, panel ile aynı Naive dili olarak yazılır. `README.md` panel satırı ve `.cursor/rules/panel.mdc` UI bölümü shadcn/Tailwind yerine Naive bileşen prop'larını söyler. `components.json` ve `src/lib/utils.ts` silinir.

Paketler `pnpm` ile çıkar: `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css`, `shadcn-vue`, `reka-ui`, `vue-sonner`, `class-variance-authority`, `clsx`, `tailwind-merge`, `vee-validate`, `@vee-validate/zod`. `naive-ui` eklenir. `@lucide/vue` ve `@vueuse/core` kalır.

## Risks / Trade-offs

- [Naive varsayılan görünümü shadcn nötr/Geist'ten ayrılır] → Kabul edilen karar. Override eklenmez.
- [Zod `issue.message` İngilizce sızar] → Kural yardımcısı yalnızca `t("validation.*")` döner.
- [`useMessage` provider dışında çağrılırsa sessizce kırılır] → Provider `App.vue`'da router'dan dışta durur; composable view setup'ında kalır.
- [Kalmış `class` veya Tailwind importu spec'i bozar] → Uygulama sonunda panel kaynaklarında `tailwind`, `shadcn`, `reka-ui`, `vee-validate` ve görsel `class=` taranır.
- [`naive-ui` paketi büyüktür] → İsimli import. Tüm kütüphane `app.use` ile bağlanmaz.

## Migration Plan

Tek değişiklik olarak panel, kural ve mimari doküman birlikte güncellenir. Veri veya API geçişi yoktur. Geri alma, değişikliği geri çevirmektir. `pnpm --filter @abinest/panel typecheck` ve `pnpm --filter @abinest/panel lint` geçmeden iş bitmez.
