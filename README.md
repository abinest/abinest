# abitrack

Proje içi çalışma alanı. Giriş yapmış bir kullanıcı proje açar, başkalarını e-posta ile davet eder ve iş o projenin içinde döner.

```
  Proje
    |-- uyeler
    |-- kanallar --> sohbet
    |-- zaman kaydi
    |-- poker lobisi
          |-- oda (bir puanlama)
                |-- konu --> oy, tekrar oy
```

- **Üyeler.** Projeyi açan kişi ilk üyedir. Üye, bir e-posta adresini davet eder. Davet kabul edilince üyelik başlar. İçeriği yalnızca üyeler görür.
- **Kanallar ve sohbet.** Kanal, projenin odasıdır. Mesajlar kanalda zaman sırasıyla akar. Düz metindir. Yazar kendi mesajını düzenler ve siler.
- **Zaman kaydı.** Üye, projede geçirdiği süreyi yazar veya tek bir sayaç çalıştırır. Kayıt bir işe, karta veya poker konusuna bağlanmaz. Projedeki kayıtları üyeler görür; herkes yalnızca kendi kaydını değiştirir.
- **Poker.** Lobi, projedeki odaları listeler. Bir oda bir puanlamadır. İçinde konular sırayla oylanır. Aynı konu aynı odada yeniden oylanabilir. Yeni bir puanlama yeni bir odadır. Konu yalnızca o odada yaşar.

---

## Stack

| Katman        | Teknoloji                                         |
| ------------- | ------------------------------------------------- |
| Monorepo      | pnpm workspaces + Turborepo                       |
| API           | NestJS + Prisma (PostgreSQL)                      |
| Panel         | Vue 3 SPA (Vite + Naive UI)                       |
| Contracts     | Zod-first `@app/contracts` (tek doğruluk kaynağı) |
| Queue / cache | Redis + BullMQ                                    |
| Storage       | S3 uyumlu (MinIO / AWS S3)                        |
| Mail          | SMTP + MJML                                       |
| Logging       | Pino (`@app/logger`)                              |
| CI / release  | GitHub Actions + Changesets + GHCR                |

**Gereksinimler:** Node `>= 22.19`, pnpm `>= 10`.

---

## Repo yapısı

```
apps/
  api/          NestJS API (+ Prisma, mail, storage, notifications)
  panel/        Vue 3 paneli
packages/
  contracts/    Zod şemaları, ErrorCode, pagination zarfları
  logger/       Pino wrapper
  eslint-config/
  tsconfig/
infra/docker/   Dockerfile'lar + Swarm stack
.github/workflows/
bruno/          API koleksiyonu
```

Paket adları `@app/*` şeklindedir (`@app/api`, `@app/panel`, …).

---

## Lokal çalıştırma

### 1. Bağımlılıklar

```bash
pnpm install
```

### 2. Ortam dosyaları

```bash
cp apps/api/.env.example apps/api/.env
cp apps/panel/.env.example apps/panel/.env
```

API `.env` içinde gerçek `DATABASE_URL` ve `JWT_ACCESS_SECRET` (≥ 32 karakter) gerekir.
Storage, mail ve notification kapalı başlar (`STORAGE_ENABLED`, `MAIL_ENABLED`, `NOTIFICATION_ENABLED`).
E-posta bildirimi için `MAIL_ENABLED=true` ve `NOTIFICATION_EMAIL_ENABLED=true` birlikte gerekir.

Postgres yerel olarak ayakta olmalıdır. Redis, MinIO ve Mailpit yalnızca ilgili bayrak açılınca gerekir.

### 3. Veritabanı

```bash
pnpm --filter @app/api db:generate
pnpm --filter @app/api db:migrate
# isteğe bağlı:
pnpm --filter @app/api db:seed
```

### 4. Geliştirme sunucuları

```bash
pnpm dev          # API (http://localhost:3000) + panel (http://localhost:5173)

# veya ayrı ayrı
pnpm api:dev      # http://localhost:3000
pnpm panel:dev    # http://localhost:5173  (/api → API proxy)
```

Panel, Vite üzerinden `/api` yolunu API'ye proxy eder. `VITE_API_BASE_URL=/api/v1` same-origin akış içindir.

### Sık kullanılan scriptler

| Komut                               | Açıklama               |
| ----------------------------------- | ---------------------- |
| `pnpm lint` / `pnpm lint:fix`       | ESLint                 |
| `pnpm format` / `pnpm format:check` | Prettier               |
| `pnpm typecheck`                    | Turbo typecheck        |
| `pnpm test`                         | Turbo test             |
| `pnpm build`                        | Tüm paketleri derle    |
| `pnpm changeset`                    | Changeset ekle         |
| `pnpm version-packages`             | Sürüm + CHANGELOG bump |
| `pnpm release`                      | Tag (`X.Y.Z`) + push   |

---

## Uygulamalar

### API (`apps/api`)

- NestJS, Zod validation, RFC 7807 problem+json, paylaşılan `ErrorCode`
- Auth: JWT access + refresh rotation (`register`, `login`, `refresh`, `logout`, `me`)
- Platform rolleri: `USER` | `ADMIN`. Proje içi yetki bundan ayrıdır ve üyelikle gelir
- Storage, mail ve notifications env ile açılır
- Env şeması: `apps/api/src/config/env.schema.ts`

Bruno koleksiyonu: `bruno/`.

### Panel (`apps/panel`)

- Giriş, kayıt ve uygulama kabuğu (sidebar / topbar), light/dark
- Pinia (oturum, tema) + TanStack Query (sunucu durumu)
- Runtime config: `/env.js` → `window.__ENV__`
- Dev'de Vite `/api` proxy; prod'da nginx aynı deseni kullanır

---

## Ortam

| Ortam     | Amaç                             |
| --------- | -------------------------------- |
| `dev`     | Lokal; Mailpit, seed, hot-reload |
| `staging` | Prod-benzeri; test anahtarları   |
| `prod`    | Canlı                            |

Repoda yalnızca `.env.example` dosyaları commit edilir.

- [`apps/api/.env.example`](./apps/api/.env.example)
- [`apps/panel/.env.example`](./apps/panel/.env.example)
- [`infra/docker/swarm/.env.example`](./infra/docker/swarm/.env.example)

---

## Docker ve sürüm

İmajlar: `infra/docker/api/Dockerfile`, `infra/docker/panel/Dockerfile`.

`main` üzerindeki [`.github/workflows/build.yml`](./.github/workflows/build.yml) değişen paketleri derler.
Tag akışı: `pnpm changeset` → `pnpm version-packages` → commit → `pnpm release`.
[`.github/workflows/release.yml`](./.github/workflows/release.yml) `api` ve `panel` imajlarını GHCR'ye gönderir.

Changesets, `@app/*` paketlerini birlikte bump eder. Root `package.json` `version` alanı tag kaynağıdır.

---

## Contracts

`@app/contracts` tek kaynaktır: istek ve yanıt Zod şemaları, `ErrorCode`, cursor sayfalama (`limit` / `cursor` / `sort` / `filter` → `{ data, nextCursor, hasMore }`).

Yeni bir DTO önce contracts'a eklenir. API ve panel oradan türetir.

---

## Geliştirme

- Yorumlar İngilizce. Kullanıcıya görünen metinler i18n üzerinden gider.
- Paketler arası bağımlılık `workspace:*`.
- Görevler kök script'lerle çalışır: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Secret commit edilmez.
- Cursor kuralları: `.cursor/rules/`.
