# Tasks

## 1. Bağımlılık ve stil sıfırlama

- [x] 1.1 `pnpm` ile `apps/panel` içine `naive-ui` ekle. `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css`, `shadcn-vue`, `reka-ui`, `vue-sonner`, `class-variance-authority`, `clsx`, `tailwind-merge`, `vee-validate` ve `@vee-validate/zod` paketlerini kaldır. `vite.config.ts` içinden Tailwind eklentisini çıkar. `package.json` içinde `naive-ui` durduğunu ve kalkan paket adlarının geçmediğini doğrula.
- [x] 1.2 `src/style.css` dosyasını `html, body, #app { height: 100%; margin: 0; }` kuralına indir. `index.html` içindeki `h-full` sınıflarını sil. `style.css` ve `index.html` içinde `tailwind`, `shadcn`, `Geist` ve `h-full` geçmediğini doğrula.

## 2. Tema, mesaj ve form kuralı

- [x] 2.1 `App.vue` içinde `NConfigProvider` ve onun altında `NMessageProvider` kur. Koyu modda `darkTheme` ver, açık modda tema prop'unu boş bırak. `themeOverrides` kullanma. vue-i18n `tr` iken `trTR` / `dateTrTR`, aksi halde `enUS` / `dateEnUS` bağla. `theme.store` `abinest.theme` ve sistem tercihini okumaya devam etsin, `classList` yazmasın. `App.vue` ve `theme.store.ts` içinde `classList` ve `themeOverrides` olmadığını doğrula.
- [x] 2.2 `src/composables/useZodForm.ts` ekle: Zod `safeParse` başarısız olunca `t("validation.email" | "validation.password" | "validation.name")` dönsün, `issue.message` dönmesin. `en.ts` ve `tr.ts` içine bu üç anahtarı ekle. Composable'ın `issue.message` içermediğini doğrula.
- [x] 2.3 `useErrorToast` `useMessage().error` kullansın. Başlık `common.error`, gövde `errors.<ErrorCode>` kalsın. Dosyada `vue-sonner` importu olmadığını doğrula.

## 3. Kabuk

- [x] 3.1 `AppLayout` genişliği `useMediaQuery("(min-width: 1024px)")` ile ayırsın. Genişte `n-layout` + `n-layout-sider`. Darda sider olmasın; topbar düğmesi aynı menüyü `n-drawer` içinde açsın, gezinme veya kapatma çekmeceyi kapatsın. Şablonda `class` olmadığını ve `1024` eşiğinin durduğunu doğrula.
- [x] 3.2 Sidebar `n-menu` olsun: dashboard her zaman, users yalnız `ADMIN`. Topbar'da tema `n-button`, dil `n-button-group`, hesap `n-dropdown` ile çıkış olsun. Auth layout uygulama adı, tema ve dil kontrollerini göstersin. Bu dosyalarda `components/ui` importu ve `class` olmadığını doğrula.

## 4. Ekranlar

- [x] 4.1 Login `loginSchema`, register `registerSchema` ile `n-form` kullansın. Geçersiz e-posta ve 8 karakterden kısa şifre istek yollamasın, alan `validation.*` metnini göstersin. Şifre alanı `show-password-on` kullansın. İki view'da `vee-validate` ve `class` olmadığını doğrula.
- [x] 4.2 Dashboard karşılama ve hesap özetini `n-card`, `n-text` ve `n-tag` ile göstersin. `DashboardView.vue` içinde `class` olmadığını doğrula.
- [x] 4.3 Kullanıcı listesi `n-input`, `n-select` ve `n-data-table` kullansın. Sayfa numarası ekleme. `hasMore` iken "daha fazla" düğmesi bir sonraki imleci istemeye devam etsin. Detay `n-form` ile boş ismi `null` yollasın, 120 karakter üstünü `validation.name` ile reddetsin, rolü `n-select` ile güncellesin. `ComboboxSelect` dosyasını sil. Liste ve detayda `components/ui` importu ve `class` olmadığını doğrula.

## 5. Kalan shadcn yüzeyi ve doküman

- [x] 5.1 `src/components/ui`, `src/components/combobox-select`, `components.json` ve `src/lib/utils.ts` dosyalarını sil. `apps/panel/src` altında bu yollara import kalmadığını doğrula.
- [x] 5.2 `ARCHITECTURE.md`, `README.md` ve `.cursor/rules/panel.mdc` panel UI satırını Naive UI ve varsayılan tema olarak güncelle. Landing satırını, uygulama repoda yokken, panel ile aynı Naive dili olarak yaz. Üç dosyada panel için `shadcn` ve `Tailwind` geçmediğini doğrula.

## 6. Doğrulama

- [x] 6.1 `pnpm --filter @abinest/panel typecheck` ve `pnpm --filter @abinest/panel lint` komutlarının geçtiğini doğrula.
- [x] 6.2 `apps/panel` kaynaklarında `tailwind`, `shadcn`, `reka-ui`, `vee-validate`, `vue-sonner` ve Vue şablonlarında `class=` aramasının boş döndüğünü doğrula.
