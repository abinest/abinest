# abinest — SaaS Boilerplate Mimari & Plan

> Bu doküman, çok-projede yeniden kullanılacak SaaS boilerplate'in mimari kararlarını,
> stack'ini ve fazlı uygulama planını içerir. Kararlar netleştikçe güncellenir.

**Durum:** 🟡 Planlama / Uygulama
**Son güncelleme:** 2026-07-26

---

## 1. Amaç

- Güncel tutulan bir **monorepo boilerplate** oluşturmak.
- Bu template'ten hızlıca yeni SaaS projeleri türetmek.
- Ortak tipler, config, tooling ve altyapıyı paylaşılan paketlerde toplamak.

---

## 2. Teknoloji Stack'i

| Katman                 | Teknoloji                                         | Not                                     |
| ---------------------- | ------------------------------------------------- | --------------------------------------- |
| Monorepo               | **pnpm workspaces + Turborepo**                   | Cache'li build/lint/test                |
| API                    | **NestJS**                                        | Modüler, DI, TypeScript-first           |
| Panel                  | **Vue 3 SPA** (Vite)                              | SPA, auth-gated uygulama                |
| Panel UI               | **Naive UI**                                      | Varsayılan açık/koyu tema                     |
| Panel state            | **Pinia + TanStack Query**                        | Client + server state ayrımı            |
| Landing                | **Nuxt**                                          | SSR/SSG, SEO                            |
| Landing UI             | **Naive UI**                                      | Uygulama henüz yok; panel ile aynı dil        |
| Landing SEO            | **`@nuxtjs/seo`**                                 | sitemap, robots, schema.org, OG, meta   |
| CMS                    | **Nuxt Content**                                  | Blog / döküman / marketing içerikleri   |
| ORM                    | **Prisma**                                        | PostgreSQL ORM                          |
| DB                     | **PostgreSQL**                                    |                                         |
| Cache / Queue          | **Redis**                                         | Cache + rate-limit + BullMQ backend     |
| Jobs                   | **BullMQ + Bull Board**                           | Konfigüre edilebilir scheduled job'lar  |
| Storage                | **MinIO** (S3 uyumlu)                             | Prod'da gerçek S3'e sıfır maliyet geçiş |
| Mail                   | Konfigüre edilebilir (SMTP/provider) + **MJML**   | Dev'de Mailpit                          |
| Logging                | **Pino**                                          | Structured JSON (prod), pretty (dev)    |
| Validation / Contracts | **Zod (zod-first)**                               | DTO + form + config tek kaynaktan       |
| Error tracking         | **Sentry**                                        | API + frontend                          |
| Testing                | **Vitest** + **Playwright** + **supertest**       | unit / e2e / API                        |
| Lint/Format            | **ESLint (detaylı) + Prettier plugin**            | Paylaşılan config                       |
| Git hooks              | **Husky + lint-staged + commitlint**              | Conventional Commits                    |
| CI/CD                  | **GitHub Actions**                                | lint / typecheck / test / build         |
| Versiyonlama           | **Changesets**                                    | Monorepo-aware sürüm + CHANGELOG        |
| i18n                   | **vue-i18n** (panel) + **@nuxtjs/i18n** (landing) |                                         |
| Container              | **Docker** (multi-stage) + docker-compose         |                                         |

### Paket yöneticisi notu
`pnpm` bilinçli tercih: monorepo için en iyi (disk verimliliği, strict isolation, workspace).

---

## 3. Mimari Kararlar (kesinleşen)

- **Multi-tenancy:** Template’te YOK. Gerekirse proje bazında eklenir (Organization /
  Membership / row-level `organizationId` vb.).
- **Billing:** Şimdilik YOK, ama **pluggable** bırakılacak.
  `plan` / `subscription` / `quota` domain modeli hazır; Stripe sonradan takılabilir.
  Plan-limit / feature-flag soyutlaması baştan var.
- **Orchestrator:** Turborepo.
- **CMS:** Nuxt Content (landing içerikleri). Panelde CRM yok.
- **Panel UI:** Naive UI, varsayılan açık/koyu tema. Utility sınıfı ve özel görsel sınıf yok.
- **Tip paylaşımı:** Zod-first — `@abinest/contracts` tek doğruluk kaynağı.
- **Yetkilendirme:** Tek katmanlı basit rol modeli (permission RBAC YOK):
  - **Platform (`User.role`):** `USER` | `ADMIN` — JWT claim `role`; `@Roles(...)` guard.
- **Panel layout:** Temel app shell + auth layout template'te hazır gelir.
- **Email templating:** MJML (hardcoded template'ler), API içindeki mail modülünde.
  Transport provider-agnostic. Görsel editör ileride gerekirse eklenir — şimdilik YOK.
- **Versiyonlama:** Changesets (`fixed: @abinest/*`). Akış: `pnpm changeset` →
  `pnpm version-packages` → commit → `pnpm release` (root `package.json` version → tag + push).
- **Landing SEO:** `@nuxtjs/seo` tek kurulum; Content frontmatter ile sayfa SEO'su;
  staging/dev noindex (`NUXT_SITE_ENV`).

### Açık / karar bekleyen
- [ ] Hedef deployment ortamı (tek VPS / k8s / hibrit) → Docker stratejisini inceltir.
- [x] Node.js LTS versiyonu: **>= 22.19** (Nuxt 4.5 `engines` ile hizalı).
- [ ] Sentry / PostHog gibi opsiyonel servisler default açık mı, opt-in mi?
- [ ] Realtime gereksinimi (WebSocket/SSE) var mı?

---

## 4. Repo Yapısı

```
abinest/
├── apps/
│   ├── api/           # NestJS
│   ├── panel/         # Vue 3 SPA (Vite + Naive UI)
│   └── web/           # Nuxt landing + Nuxt Content CMS
├── packages/
│   ├── contracts/     # Zod şemaları + tipler (DTO, entity, API sözleşmeleri, job payloads)
│   ├── config/        # env validation + ortak runtime config
│   ├── logger/        # Pino wrapper
│   ├── eslint-config/ # paylaşılan ESLint + Prettier
│   └── tsconfig/      # paylaşılan tsconfig'ler
├── infra/
│   └── docker/        # Dockerfile'lar + compose (dev & prod)
├── .cursor/
│   └── rules/         # proje kuralları (modül yapısı, commit vs.)
├── .github/
│   └── workflows/     # CI pipeline'ları
├── turbo.json
├── pnpm-workspace.yaml
├── package.json
└── ARCHITECTURE.md
```

---

## 5. Modül / Özellik Kapsamı (API)

### Çekirdek
- **Auth:** JWT access + refresh (rotation), email verification, password reset,
  OAuth (Google/GitHub), opsiyonel 2FA, session/device yönetimi.
- **Roller:** Tek katman (permission RBAC YOK):
  - Platform: `User.role` = `USER` | `ADMIN` (JWT `role`); `@Roles(...)`.
  Hierarchy: `ADMIN` → `USER`.
- **Users:** profil, hesap yönetimi.

### API Sözleşme Standartları
- **Merkezi exception handler:** Global exception filter → tüm hatalar tek noktadan,
  tutarlı formatta döner. `try/catch` dağınıklığı yok.
- **Standart hata formatı:** RFC 7807 `application/problem+json`
  (`type`, `title`, `status`, `detail`, `code`, `traceId`).
- **Paylaşılan hata kodları:** `@abinest/contracts` içinde merkezi `ErrorCode` enum'u
  (ör. `AUTH_INVALID_CREDENTIALS`, `USER_NOT_FOUND`, `VALIDATION_FAILED`). API ve
  frontend aynı kodları paylaşır → i18n mesaj eşlemesi ve tip güvenli hata yönetimi.
- **Pagination standardı:** Tüm liste endpoint'leri aynı sözleşme.
  - Cursor-based (varsayılan): `?limit=` + `?cursor=`; yanıt `{ data, nextCursor, hasMore }`.
  - Filtre/sort konvansiyonu: `?sort=field:asc|desc`, `?filter[field]=value`.
  - Yanıt zarfı ve parametreler `@abinest/contracts` şemalarıyla tiplenir.
- **Idempotency:** Kritik mutation'larda `Idempotency-Key` header desteği (opsiyonel, ileride).

### Altyapı
- **Config validation** (Zod, başlangıçta fail-fast).
- **Rate limiting / throttling** (@nestjs/throttler + Redis).
- **Health checks** (@nestjs/terminus) — Docker/k8s probe.
- **API versioning** (`/v1`).
- **Swagger/OpenAPI** dokümantasyonu.
- **Audit log** (kim, ne zaman, ne yaptı).
- **Storage** modülü (MinIO/S3, presigned URL).
- **Mail** modülü (provider-agnostic, template'li).
- **Notification** modülü (konfigüre edilebilir kanallar).
- **Jobs** (BullMQ, scheduled + on-demand, Bull Board UI).

### Güvenlik
- helmet, CORS, CSRF politikaları.
- Input sanitization + Zod validation.
- Secrets yönetimi yaklaşımı.

### Gözlemlenebilirlik
- Pino structured logging (request-id, user-id korelasyonu).
- Sentry error tracking.
- (Opsiyonel) OpenTelemetry tracing.

---

## 6. Frontend Kapsamı

### Panel (Vue 3 SPA)
- Vite + Vue 3 `<script setup>` + TypeScript.
- Naive UI, varsayılan açık/koyu tema.
- Pinia (client state) + TanStack Query (server state).
- Vue Router (auth guard'lar).
- vue-i18n.
- **Temel layout:** app shell (sidebar + topbar + content), auth layout (login/register),
  responsive, tema (light/dark), org switcher, kullanıcı menüsü.
- Auth akışları, rol-farkında (role-aware) menü/guard, CRUD ekranları (DataTable).

### Landing / Web (Nuxt)
- Nuxt + Nuxt Content (CMS).
- Naive UI, varsayılan açık/koyu tema (uygulama henüz yok; panel ile aynı dil).
- `@nuxtjs/i18n` (`en`/`tr`, `prefix_except_default`) + Content locale klasörleri
  (`content/en`, `content/tr` → `content_en` / `content_tr`, default locale fallback).
- **SEO altyapısı (`@nuxtjs/seo`):**
  - Site config: `site.url` / `name` / `description` + `NUXT_SITE_*` env (canonical kaynağı).
  - `robots.txt` + meta robots; `NUXT_SITE_ENV=production` dışında noindex.
  - i18n-aware `sitemap.xml` (locale sitemap'leri); Content frontmatter `sitemap` alanı.
  - Schema.org JSON-LD (Organization identity + sayfa `schemaOrg` frontmatter).
  - Dinamik OG image (`nuxt-og-image`, `app/components/OgImage/Default.satori.vue`).
  - Sayfa meta: Content `seo` / `title` / `description` → `usePageSeo()` composable.
  - Canonical + hreflang (`@nuxtjs/i18n` + SEO utils).
- Performans (Lighthouse hedefli).

---

## 7. Paylaşılan Paketler

- **`@abinest/contracts`** — Zod şemaları → hem NestJS (nestjs-zod) hem frontend form
  validation hem TanStack Query tipleri. Job payload, event, config şemaları da burada.
  Ayrıca **paylaşılan `ErrorCode` enum'u** + pagination/hata yanıt zarfı şemaları
  (modüller ve frontend arası ortak sözleşme).
- **`@abinest/config`** — env schema + parse/validate.
- **`@abinest/logger`** — Pino instance + context helpers.
- **`@abinest/eslint-config`** — detaylı ESLint + Prettier.
- **`@abinest/tsconfig`** — base/nest/vue/nuxt tsconfig'leri.

---

## 8. DevOps & Docker

- **Dev:** `docker-compose` → Postgres + Redis + MinIO + Mailpit tek komutla.
- **Prod:** her app için multi-stage Dockerfile (`turbo prune` + pnpm `--filter` ile ince imaj).
- **CI (GitHub Actions):** install → lint → typecheck → test → build. (Turbo cache).
- **Migration & seed:** Prisma migrate + seed script (demo kullanıcı).

### Environment Stratejisi (dev / staging / prod)
- **dev:** lokal geliştirme. `.env` (git-ignored) + `docker-compose` servisleri.
  Debug log, hot-reload, seed data, Mailpit (gerçek mail gitmez).
- **staging:** prod'un birebir kopyası (prod-benzeri config). Gerçek entegrasyonlar
  (test key'leri), migrate otomatik, QA/preview ortamı.
- **prod:** canlı. Secrets vault'tan, structured JSON log, Sentry açık, migrate
  deploy pipeline'ında kontrollü çalışır.
- Ortam `NODE_ENV` + `APP_ENV` (dev/staging/prod) ile ayrışır; config Zod ile her
  ortamda başlangıçta doğrulanır (fail-fast).
- Her ortam için ayrı `.env` dosyası; repoda sadece **`.env.example`** (tüm parametreler
  + açıklama) bulunur, gerçek değerler asla commit edilmez.

---

## 9. Cursor Rules (planlanan)

- Comments in English; no narrating comments.
- Conventional Commits + Changesets.
- Secrets never committed (`.env.example` only).
- NestJS modül/dosya yapısı standardı.
- Zod-first contract kuralı (tipleri elle yazma, contracts'tan türet).
- Commit convention (Conventional Commits).
- Import sıralama / path alias kuralları.

---

## 10. Uygulama Planı (Fazlar)

### Faz 0 — İskelet
- [x] pnpm workspace + Turborepo kurulumu
- [x] Paylaşılan `tsconfig` + `eslint-config` + Prettier
- [x] Changesets kurulumu (sürüm + CHANGELOG) + `pnpm release` (tag + push)
- [x] `.cursor/rules/` temel kurallar

### Faz 1 — Çekirdek Backend
- [x] NestJS app iskeleti + config validation (Zod)
- [x] Prisma şeması (User + RefreshToken + Notification) + migrate
- [x] Auth (JWT + refresh)
- [x] Basit rol modeli + role guard (platform `UserRole`)
- [x] Merkezi exception handler + RFC 7807 hata formatı + `ErrorCode` enum (contracts)
- [x] Pagination/filter/sort standardı (contracts şemaları)
- [x] Pino logging + request/user korelasyon
- [ ] Swagger + health check + throttler

### Faz 2 — Altyapı Modülleri
- [x] Storage (MinIO/S3)
- [x] Mail (provider-agnostic SMTP transport + raw `.mjml` template dosyaları)
- [x] Notification (kanal-agnostik: in-app + email/sms, BullMQ üstünden)
- [ ] Audit log

### Faz 3 — Contracts & Panel
- [x] `@abinest/contracts` (Zod) + nestjs-zod entegrasyonu
- [x] Panel iskeleti (Vite + Vue + Naive UI)
- [x] Temel layout (app shell: sidebar + topbar, auth layout, light/dark)
- [x] Auth akışları + org switcher + role-aware menü/guard
- [x] TanStack Query + contracts tip paylaşımı
- [x] vue-i18n

### Faz 4 — Landing & CMS
- [x] Nuxt app + Nuxt Content
- [x] SEO altyapısı (`@nuxtjs/seo`: sitemap/robots/schema.org/OG/meta + Content frontmatter)
- [x] @nuxtjs/i18n

### Faz 5 — Prod Hazırlık
- [x] Multi-stage Dockerfile'lar (api/panel/web)
- [x] GitHub Actions CI
- [ ] Sentry entegrasyonu
- [x] README + kullanım dokümanı (template türetme / rename checklist)

### Faz 6 — Opsiyonel / İleri
- [ ] Billing (Stripe) pluggable modül
- [ ] Feature flags / quota metering
- [ ] OpenTelemetry
- [ ] PostHog analytics
- [ ] Realtime (WebSocket/SSE)
- [ ] Görsel email editörü (@lab2view/vue-email-editor) — gerekirse

---

## 11. Notlar / Kararlar Günlüğü

- `2026-07-23` — İlk mimari kararlar alındı (tenancy, orchestrator, UI kit, contracts).
- `2026-07-23` — Panel UI: başlangıçta PrimeVue seçildi (Vuetify yerine; DataTable + marka esnekliği).
- `2026-07-23` — Yetkilendirme sadeleştirildi: detaylı RBAC (CASL) çıkarıldı, sadece basit rol modeli.
- `2026-07-23` — Panelde temel layout (app shell + auth layout) kapsama eklendi.
- `2026-07-24` — Email templating: MJML secildi
- `2026-07-24` — Versiyonlama: Changesets seçildi (Faz 0'a taşındı, çekirdek tooling).
- `2026-07-26` — Changesets kuruldu (`fixed: @abinest/*`, privatePackages version). Root scriptler:
  `changeset` / `version-packages` / `release` (root `package.json` version → tag + push).
- `2026-07-24` — API standartları eklendi: merkezi exception handler + RFC 7807, paylaşılan
  `ErrorCode` enum (contracts), cursor-based pagination standardı.
- `2026-07-24` — Environment stratejisi (dev/staging/prod) + `.env.example` kararlaştırıldı.
- `2026-07-25` — Generic pagination/filter/sort standardı `@abinest/contracts`'a eklendi:
  cursor-based query (`limit`/`cursor`/`sort`/`filter`) + `{ data, nextCursor, hasMore }`
  yanıt zarfı factory'leri, `buildCursorPage` helper'ı.
- `2026-07-25` — Pino logging kuruldu: `@abinest/logger` (structured JSON / dev pretty, secret
  redaction) + API'de `nestjs-pino`. `x-request-id` korelasyonu (log + response header) ve
  authenticated isteklerde `tenantId`/`userId` alanları; exception filter aynı `traceId`'yi paylaşır.
- `2026-07-25` — Storage modülü kuruldu: backend-agnostic `StorageService` arayüzü +
  `STORAGE_SERVICE` token, `@aws-sdk/client-s3` tabanlı `S3StorageService` (MinIO / RustFS / AWS S3,
  `forcePathStyle` ile portatif). put/get/stat/exists/delete/list + presigned upload/download URL'leri;
  hatalar `STORAGE_OBJECT_NOT_FOUND` / `STORAGE_OPERATION_FAILED` kodlarıyla `AppException`'a maplenir.
- `2026-07-26` — Panel Vue SPA ayağa kalktı: bootstrap (`main`/`App`), router + auth guard,
  AuthLayout + AppShell, login/register/dashboard, TanStack Query + vue-i18n + light/dark.
- `2026-07-26` — Panel UI: PrimeVue **5** + `@primeuix/themes`; lisans `VITE_PRIMEUI_LICENSE` ile.
- `2026-07-26` — Panel UI: PrimeVue lisansından çıkıldı.
- `2026-07-26` — Landing (`apps/web`) initialize: Nuxt 4 + Nuxt Content (`content` template),
  paket `@abinest/web`, port `3001`, shared ESLint/Prettier + turbo (`web:dev` / `web:build`).
  Node `engines` **>= 22.19** (Nuxt 4.5); Content için `better-sqlite3` eklendi.
- `2026-07-26` — Landing i18n: `@nuxtjs/i18n` (`en`/`tr`, `prefix_except_default`) + Nuxt
  Content locale koleksiyonları (`content_en` / `content_tr`, fallback default locale).
- `2026-07-26` — Notification altyapısı: BullMQ queue + kanal adapter'ları (in-app / email stub /
  sms stub), Prisma `Notification` + `NotificationDelivery`, in-app HTTP API (list/read/read-all).
  Mail/SMS gerçek transport sonraya; WhatsApp ve Bull Board Jobs fazına bırakıldı.
- `2026-07-26` — Mail modülü: `MAIL_TRANSPORT` + SMTP (nodemailer/Mailpit), hardcoded MJML
  template registry (`mjml2html`), `MailService.send` / `sendTemplate`. Notification email
  kanalı MailService'e bağlandı (`NOTIFICATION_EMAIL_ENABLED`).
- `2026-07-26` — Rol sistemi: platform `UserRole` (`USER`/`ADMIN`) + tenant `MembershipRole`
  (`OWNER`/`ADMIN`/`MEMBER`). JWT claim'lerinde platform role + aktif org + membership role;
  `@Roles` / `@MembershipRoles` guard'ları claim-based (hierarchy). Org switch endpoint eklendi;
  header ile tenant taşıma kaldırıldı.
- `2026-07-26` — Landing SEO initialize: `@nuxtjs/seo` (sitemap, robots, schema.org, og-image,
  seo-utils, site-config) + `satori`/`@resvg/resvg-js`. Content SEO schema'ları; `usePageSeo` +
  `Default.satori` OG template; `NUXT_SITE_*` env (dev/staging noindex, prod index).
  Canonical/hreflang i18n ile.
- `2026-07-26` — Root `README.md`: template odaklı kurulum, uygulama özeti, Docker/CI/release
  ve yeni repo türetirken `abinest` rename checklist'i eklendi.
- `2026-08-05` — Multi-tenancy template’ten tamamen kaldırıldı (Organization / Membership /
  JWT org claim / switch-org / MembershipRoles). Auth = User + `UserRole` only.
  Gerekirse proje bazında eklenir.
- `2026-08-06` — Storage / mail / notification opt-in: `STORAGE_ENABLED` / `MAIL_ENABLED` /
  `NOTIFICATION_ENABLED` (default `false`). Kapalıyken Nest modülü register edilmez ve
  feature env’leri zorunlu değil. `NOTIFICATION_EMAIL_ENABLED` ⇒ `MAIL_ENABLED` +
  `NOTIFICATION_ENABLED` (Zod fail-fast). Redis yalnızca notification açıkken gerekir.
- `2026-10-12` — Panel UI: **Naive UI**, varsayılan açık/koyu tema. Utility sınıfı kalkar.
  Landing uygulaması repoda yok; geldiğinde panel ile aynı Naive dilini kullanır.
- `2026-10-14` — Notification modülü her zaman yüklenir. `NOTIFICATION_ENABLED` kapalıyken
  `NotificationService` iş yapmaz ve disabled loglar; BullMQ ve Redis bağlanmaz. Proje
  bildirimleri `ProjectNotifier` üzerinden gider. `DisabledJoinNotifier` ve `JOIN_NOTIFIER` kalktı.
- `2026-11-13` — Plugin runtime: her çalışan plugin API process'inde kendi `worker_threads`
  worker'ında çalışır (host `apps/api/src/plugins`, RPC `birpc`). Bu bir **hata izolasyonu**dur,
  güvenlik sınırı değil: worker aynı process'te `fs` / `env` / `child_process` erişimini korur.
  Route/command kaydı `start` boyunca worker'da buffer'lanır, `start` bitince host tek seferde
  doğrular (ya hepsi ya hiçbiri). Zaman aşımı ve liveness ayarları `PLUGIN_*` env'leri ile
  host config'inde; worker ölünce otomatik restart yok, `enabled` değişmez. Dev hot reload: `PLUGINS_WATCH` (verilmezse `development`'ta açık, production/test'te kapalı) açıkken chokidar her plugin'in `dist/index.js` ve `plugin.json` dosyasını izler; değişimde (300 ms debounce, plugin başına seri) yalnız o plugin stop-then-start ile yeniden yüklenir. Reload'da `db.migrate` false'tur (yeni migration için API restart ya da plugin'i kapat/aç). Kök `pnpm dev` yalnız API + panel çalıştırır; plugin source'unu derletmek için plugin klasöründe `pnpm dev` (`abinest watch`) çalıştırılır.
- `2026-11-13` — **Rebrand: abitrack → abinest.** Ürün ve GitHub org/repo (`abinest/abinest`)
  `abinest` oldu; workspace scope'u `@app/*` yerine `@abinest/*`. Plugin bundler
  `packages/cli` altına taşındı (`@abinest/cli`, bin `abinest`). Tarayıcı storage anahtarları
  (`abinest.theme`, `abinest.locale` vb.) migration olmadan yeniden adlandırıldı; gerçek kullanıcı
  yok, bu yüzden tercihler bir kez sıfırlanır. `auth.store.ts` içindeki eski token temizliği
  (`LEGACY_*_TOKEN_KEY`, `purgeLegacyTokenStorage`) kaldırıldı. Eski adla derlenmiş
  plugin `dist` çıktıları `@app/plugin-sdk-server`'ı import eder ve yeniden derlenmelidir.
- `2026-11-13` — **Paket dağıtımı: GitHub Packages.** `packages/*` (altı paket) `X.Y.Z` tag'inde
  GitHub Packages npm registry'sine (`https://npm.pkg.github.com`) yayınlanır. Yayın
  `pnpm -r --filter "./packages/*" publish --no-git-checks` ile yapılır; `changeset publish`
  per-package tag ürettiği için kullanılmaz. `scripts/check-release-versions.mjs` upload'dan önce
  tüm sürümlerin tag ile eşleştiğini ve manifest metadata'sını (`publishConfig.registry`,
  `repository`, `private` yok) doğrular. Görünürlük `repository` bağlantısı üzerinden repo'dan
  (private) gelir. Aynı sürüm yeniden yayınlanmaz; hatalı sürüm yeni patch ile düzeltilir.
- `2026-11-14` — Panel plugin UI (`add-plugin-panel-sdk`): `plugin.json` `ui: true` olan plugin
  `src/ui.ts` giriş noktasını `abinest build` ile `dist/ui.js` (+ `dist/ui.css`) olarak derler
  (Vite library mode + `@vitejs/plugin-vue`, yani SFC desteklenir). Panel yeniden build edilmez:
  oturum açıldıktan sonra panel `GET /api/v1/plugins/ui` ile çalışan `ui` plugin'lerini listeler,
  asset'leri aynı origin'den (`/api/v1/plugins/:id/ui.js|css`, yalnız bu iki sabit dosya) yükler.
  `vue` ve `naive-ui` plugin bundle'ına girmez; CLI bu import'ları `window.__ABINEST__` (host'un
  kendi örnekleri, naive-ui lazy chunk) okuyan sanal modüllere çevirir, `vue/*` ve `@vue/*`
  import'ları build'i kırar. Kayıt `setup(ctx)` boyunca buffer'lanır ve ya hepsi ya hiçbiri commit
  edilir; hatalı plugin yalnız kendini düşürür (`PluginBoundary`). İlk slot `room.header.actions`.
  Bu da bir güvenlik sınırı değil: first-party plugin kodu panel origin'inde kullanıcının oturumuyla
  çalışır. Devre dışı plugin'in UI'ı sayfa yenilenince kaybolur. Vue sürüm uyumu şimdilik yalnız
  peer aralıklarıyla (`vue ^3.5`, `naive-ui ^2.45`); zorlama `decouple-package-versions-plugin-compat`'a ait.
- `2026-11-16` — Plugin arşivi (`add-cli-pack`): `abinest build` / `watch` server girişini tüm
  bağımlılıklarıyla `dist/index.js` içine gömer; yalnız Node yerleşik modülleri dışarıda kalır
  (`@abinest/plugin-sdk-server`, `zod`, Prisma runtime ve `pg` dahil). Bundle başına
  `createRequire` / `__filename` / `__dirname` banner'ı eklenir ve source map `linked` yazılır;
  minify yoktur (gzip'te ~%2 kazanç, okunur stack trace kaybı). `abinest pack [--out <dir>]` önce
  build'i çalıştırır, sonra `<id>-<version>.tgz` üretir (varsayılan çıktı `<plugin>/out/`) (`plugin.json`, `dist/*`, `storage` için
  `prisma.config.ts` + `prisma/schema.prisma` + `prisma/migrations/**`), yanına `sha256sum`
  biçiminde `.tgz.sha256` yazar. Arşiv deterministiktir (`tar` portable, sabit mtime, mode 0644,
  sıralı girişler, OS-nötr gzip başlığı). Ertelenenler: migration'ı kimin uygulayacağı (öneri:
  host kendi Prisma CLI'ı ile `start` öncesi; plugin içindeki `runPrismaMigration` ve
  `prisma.config.ts`'in `prisma/config` import'u `node_modules`'suz arşivde çözülmez),
  worker'da `--enable-source-maps`, arşivin API tarafından indirilip kurulması, imza, host API
  uyumluluğu ve sürüm kaynağı (`plugin.json` mı `package.json` mı).
- `2026-11-16` — Bundler Prisma'dan bağımsız (`cli-build-prisma-independent`): `abinest build` /
  `watch` / `pack` artık `prisma generate` çalıştırmaz ve `prisma/` değişikliklerine tepki vermez;
  client üretimi plugin geliştiricisinin sorumluluğundadır. `abinest migrate --create-only` Prisma
  CLI'ı kullanmaya devam eder.
