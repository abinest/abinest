# abitrack

Güncel tutulan **SaaS boilerplate monorepo**. Bu repo bir uygulama değil; yeni projelerin türetildiği **GitHub template**.

Yeni bir ürün açarken: *Use this template* → clone → aşağıdaki [Template’den proje türetme](#templateden-proje-türetme) checklist’ini uygula → stack’i kendi domain’ine göre genişlet.

Mimari kararlar, faz planı ve karar günlüğü: [`ARCHITECTURE.md`](./ARCHITECTURE.md).

---

## Stack

| Katman        | Teknoloji                                         |
| ------------- | ------------------------------------------------- |
| Monorepo      | pnpm workspaces + Turborepo                       |
| API           | NestJS + Prisma (PostgreSQL)                      |
| Panel         | Vue 3 SPA (Vite + shadcn-vue + Tailwind)          |
| Contracts     | Zod-first `@app/contracts` (tek doğruluk kaynağı) |
| Queue / cache | Redis + BullMQ                                    |
| Storage       | S3 uyumlu (MinIO / AWS S3)                        |
| Mail          | SMTP + hardcoded MJML (API mail modülü)           |
| Logging       | Pino (`@app/logger`)                              |
| CI / release  | GitHub Actions + Changesets + GHCR                |

**Gereksinimler:** Node `>= 22.19`, pnpm `>= 10`.

---

## Repo yapısı

```
apps/
  api/          NestJS API (+ Prisma, mail, storage, notifications)
  panel/        Vue 3 yönetim paneli
packages/
  contracts/    Zod şemaları, ErrorCode, pagination zarfları
  logger/       Pino wrapper
  eslint-config/
  tsconfig/
infra/docker/   Dockerfile'lar + Swarm stack
.github/workflows/
.cursor/rules/
bruno/          API koleksiyonu
```

Workspace paket adları `@app/*` şeklindedir (`@app/api`, `@app/panel`, …). Bu scope monorepo içi alias’tır; ürün markasından bağımsızdır. İstersen [scope rename](#opsiyonel-app-scope-rename) bölümüne bak.

---

## Hızlı başlangıç (template’i lokal çalıştırma)

### 1. Bağımlılıklar

```bash
pnpm install
```

### 2. Ortam dosyaları

```bash
cp apps/api/.env.example apps/api/.env
cp apps/panel/.env.example apps/panel/.env
```

API `.env` içinde en azından gerçek `DATABASE_URL` ve `JWT_ACCESS_SECRET` (≥ 32 karakter) doldur.
Storage / mail / notification **opt-in**: `STORAGE_ENABLED` / `MAIL_ENABLED` / `NOTIFICATION_ENABLED`
(default `false`). Açınca ilgili env bloğunu doldur; email notification için ayrıca
`MAIL_ENABLED=true` ve `NOTIFICATION_EMAIL_ENABLED=true` gerekir (aksi halde API boot fail-fast).

Lokal bağımlılıklar (Postgres, ve açtıysan Redis / MinIO / Mailpit) ayrı bir infra ortamında
çalışmalı; Swarm örneği `infra/docker/swarm/` altında uygulama stack’ini tanımlar
(DB/Redis/MinIO harici `EXTERNAL_NETWORK` üzerinden bağlanır).

### 3. Veritabanı

```bash
pnpm --filter @app/api db:generate
pnpm --filter @app/api db:migrate
# isteğe bağlı:
pnpm --filter @app/api db:seed
```

### 4. Geliştirme sunucuları

```bash
# hepsi (turbo)
pnpm dev

# veya ayrı ayrı
pnpm api:dev      # http://localhost:3000
pnpm panel:dev    # http://localhost:5173  (/api → API proxy)
```

Panel, Vite üzerinden `/api` path’ini API’ye proxy eder. `VITE_API_BASE_URL=/api/v1` varsayılanı same-origin akış içindir.

### Sık kullanılan scriptler

| Komut                               | Açıklama                                        |
| ----------------------------------- | ----------------------------------------------- |
| `pnpm lint` / `pnpm lint:fix`       | ESLint                                          |
| `pnpm format` / `pnpm format:check` | Prettier                                        |
| `pnpm typecheck`                    | Turbo typecheck                                 |
| `pnpm test`                         | Turbo test                                      |
| `pnpm build`                        | Tüm paketleri derle                             |
| `pnpm changeset`                    | Changeset ekle                                  |
| `pnpm version-packages`             | Sürüm + CHANGELOG bump                          |
| `pnpm release`                      | Tag (`X.Y.Z`) + push (temiz working tree şart) |

---

## Template’den proje türetme

### A. Repo oluştur (GitHub template)

1. GitHub’da **Use this template** → yeni repo (her zaman full stack).
2. Clone et.
3. Aşağıdaki rename checklist’ini uygula (marka / slug / domain).
4. Secrets ve gerçek env değerlerini **asla** commit etme; sadece `.env.example` dosyaları tracked kalır.

### B. Rename checklist

Placeholder marka: **`abitrack`**. Örnek slug: `acme`.

#### 1. Kök / paket kimliği

| Dosya              | Ne değiştirilir                                            |
| ------------------ | ---------------------------------------------------------- |
| `package.json`     | `"name": "abitrack"` → proje adı                       |
| `bruno/bruno.json` | `"name": "abitrack"`                                   |
| `ARCHITECTURE.md`  | Başlık ve `abitrack` referansları                      |

#### 2. Marka metinleri (landing / SEO / mail)

| Dosya                                                | Alan                                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| `apps/web/nuxt.config.ts`                            | `site.name`, schema `name`, `cookieKey` (`abitrack.web.locale` → `acme.web.locale`) |
| `apps/web/.env.example`                              | `NUXT_SITE_NAME`, description                                                  |
| `apps/web/i18n/locales/en.json` + `tr.json`          | `appName`                                                                      |
| `apps/web/content/en/*.md` + `tr/*.md`               | title / seo / schemaOrg name                                                   |
| `apps/web/app/components/OgImage/Default.satori.vue` | varsayılan title + görünür marka metni                                         |
| `apps/api/.env.example`                              | `MAIL_FROM`, `MAIL_APP_NAME`                                                   |
| `apps/api/src/config/env.schema.ts`                  | `MAIL_FROM` / `MAIL_APP_NAME` default değerleri                                |
| `apps/panel/index.html`                              | `<title>`                                                                      |
| `apps/panel/src/locales/en.ts` + `tr.ts`             | `common.appName`                                                               |

#### 3. Tarayıcı storage anahtarları

| Dosya                                  | Key’ler                                       |
| -------------------------------------- | --------------------------------------------- |
| `apps/panel/src/stores/auth.store.ts`  | `abitrack.accessToken`, `abitrack.refreshToken`         |
| `apps/panel/src/stores/theme.store.ts` | `abitrack.theme`                                   |
| `apps/panel/src/plugins/i18n.ts`       | `abitrack.locale`                                  |
| `apps/web/nuxt.config.ts`              | `abitrack.web.locale` (cookie)                     |

#### 4. Docker / Swarm

| Dosya                             | Ne değiştirilir                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------- |
| `infra/docker/swarm/stack.yml`    | Stack / network / image adları (`abitrack-api`…), `MAIL_*` / `NUXT_SITE_NAME`        |
| `infra/docker/swarm/.env.example` | Image adları, DB adı örneği, mail/site name, deploy stack adı                   |

#### 5. Arama ile doğrula

```bash
rg -n '\\bkc5\\b' --glob '!pnpm-lock.yaml' --glob '!**/node_modules/**' --glob '!**/.git/**'
```

### C. Rename sonrası yapılacaklar

1. `pnpm install`
2. Env dosyalarını kopyala ve prod/staging değerlerini doldur
3. Prisma migrate + (gerekirse) seed
4. `pnpm lint && pnpm typecheck && pnpm build`
5. GitHub repo settings: Actions izinleri, GHCR package visibility
6. İlk changeset / sürüm politikasını belirle (`0.1.0` ile başlamak yaygın)

### Opsiyonel: `@app` scope rename

`@app/*` paket scope’unu değiştirmek **zorunlu değildir**. Değiştirirsen (ör. `@acme/*`):

- Tüm `package.json` `name` alanları
- Import path’leri (`from "@app/contracts"` → `from "@acme/contracts"`)
- Root script filter’ları (`--filter=@app/api` …)
- `.changeset/config.json` → `"fixed": [["@acme/*"]]`
- CI workflow filter’ları (`.github/workflows/build.yml`)
- Vite alias (`apps/panel/vite.config.ts`)

Bu büyük bir mechanical refactor; çoğu projede scope’u olduğu gibi bırakıp yalnızca marka (`abitrack`) rename’i yeterlidir.

---

## Uygulamalar

### API (`apps/api`)

- NestJS, Zod validation (`nestjs-zod`), RFC 7807 problem+json, paylaşılan `ErrorCode`
- Auth: JWT access + refresh rotation
- Roller (permission RBAC yok): platform `USER` \| `ADMIN`
- Multi-tenancy yok (gerekirse proje bazında eklenir)
- Modüller (opt-in env): storage (S3), mail (MJML), notifications (BullMQ)
- Env şeması: `apps/api/src/config/env.schema.ts` (fail-fast; feature flag’ler default false)

Bruno koleksiyonu: `bruno/`.

### Panel (`apps/panel`)

- Auth layout + app shell (sidebar / topbar), light/dark
- Pinia (client) + TanStack Query (server)
- Runtime config: `/env.js` → `window.__ENV__` (Docker entrypoint inject eder; secret koyma)
- Dev’de Vite `/api` proxy; prod’da nginx aynı pattern


---

## Ortam stratejisi

| Ortam     | Amaç                                 |
| --------- | ------------------------------------ |
| `dev`     | Lokal; Mailpit, seed, hot-reload     |
| `staging` | Prod-benzeri; test key’ler, QA       |
| `prod`    | Canlı; secrets vault, structured log |

Ortam ayrımı `NODE_ENV` + uygulama env’leri ile yapılır. Repoda yalnızca `.env.example` dosyaları commit edilir.

Detaylı değişken listeleri:

- [`apps/api/.env.example`](./apps/api/.env.example)
- [`apps/panel/.env.example`](./apps/panel/.env.example)
- [`apps/web/.env.example`](./apps/web/.env.example)
- [`infra/docker/swarm/.env.example`](./infra/docker/swarm/.env.example)

---

## Docker & CI/CD

### İmajlar

Multi-stage Dockerfile’lar:

- `infra/docker/api/Dockerfile`
- `infra/docker/panel/Dockerfile`

### CI (push → `main`)

[`.github/workflows/build.yml`](./.github/workflows/build.yml) — değişen path’lere göre `@app/api` / `@app/panel` / `@app/web` build.

### Release (tag)

1. `pnpm changeset` → değişiklikleri kaydet
2. `pnpm version-packages` → sürüm + `CHANGELOG.md`
3. Commit
4. `pnpm release` → `X.Y.Z` tag + push

[`.github/workflows/release.yml`](./.github/workflows/release.yml) tag’de:

- GHCR’ye `api` / `panel` / `web` imajlarını push eder  
  (`ghcr.io/<owner>/<repo>/{api,panel,web}`)
- `CHANGELOG.md`’den notları çıkarıp GitHub Release oluşturur

---

## Contracts & API sözleşmeleri

`@app/contracts` tek kaynak:

- Request/response Zod şemaları
- `ErrorCode` enum (API + panel i18n eşlemesi)
- Cursor-based pagination: `limit` / `cursor` / `sort` / `filter` → `{ data, nextCursor, hasMore }`

Yeni DTO’yu önce contracts’a ekle; API ve panel oradan türetir. Elle duplicate type yazma.

---

## Versiyonlama

Changesets, `fixed: @app/*` ile paketleri birlikte bump eder. Root `package.json` `version` alanı release tag kaynağıdır.

Akış özeti: changeset → version-packages → commit → `pnpm release`.

---

## Geliştirme kuralları (özet)

- Yorumlar İngilizce; kullanıcıya dönük metinler i18n üzerinden.
- Cross-package bağımlılık: `workspace:*`.
- Görevleri Turbo/pnpm script’leriyle çalıştır (`pnpm lint`, `pnpm typecheck`, …).
- Secret commit etme.
- Detaylı Cursor kuralları: `.cursor/rules/`.

---

## Yol haritası (özet)

Tam checklist: [`ARCHITECTURE.md` §10](./ARCHITECTURE.md).

**Hazır / büyük ölçüde hazır:** monorepo iskeleti, contracts, auth + roller, exception/pagination standartları, logging, storage, mail, notifications, panel layout, landing + SEO, Docker imajları, CI/release.

**Sırada / opsiyonel:** Swagger + health + throttler, audit log, Sentry, billing (Stripe), feature flags, OpenTelemetry, görsel email editörü.

---

## Katkı / template’i güncel tutma

Bu repo **upstream template** olarak yaşar:

1. Ortak iyileştirmeleri burada yap.
2. Changesets ile sürümle; GHCR imajları tag ile yayınlanır.
3. Türetilmiş ürün repolarına ihtiyaç duyulan fix’leri cherry-pick / sync et.

Ürün-spesifik domain kodunu template’e geri basma; template’de yalnızca yeniden kullanılabilir altyapı ve pattern’ler kalsın.
