# abinest

Proje içi çalışma alanı. Giriş yapmış bir kullanıcı proje açar, başkalarını e-posta ile davet eder ve iş o projenin içinde döner.

```
  Proje
    |-- uyeler
    |-- kanallar --> sohbet
```

- **Üyeler.** Projeyi açan kişi ilk üyedir. Üye, bir e-posta adresini davet eder. Davet kabul edilince üyelik başlar. İçeriği yalnızca üyeler görür.
- **Kanallar ve sohbet.** Kanal, projenin odasıdır. Mesajlar kanalda zaman sırasıyla akar. Düz metindir. Yazar kendi mesajını düzenler ve siler.

---

## Stack

| Katman        | Teknoloji                                             |
| ------------- | ----------------------------------------------------- |
| Monorepo      | pnpm workspaces + Turborepo                           |
| API           | NestJS + Prisma (PostgreSQL)                          |
| Panel         | Vue 3 SPA (Vite + Naive UI)                           |
| Contracts     | Zod-first `@abinest/contracts` (tek doğruluk kaynağı) |
| Queue / cache | Redis + BullMQ                                        |
| Storage       | S3 uyumlu (MinIO / AWS S3)                            |
| Mail          | SMTP + MJML                                           |
| Logging       | Pino (`@abinest/logger`)                              |
| CI / release  | GitHub Actions + Changesets + GHCR                    |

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

Paket adları `@abinest/*` şeklindedir (`@abinest/api`, `@abinest/panel`, …).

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
pnpm --filter @abinest/api db:generate
pnpm --filter @abinest/api db:migrate
# isteğe bağlı:
pnpm --filter @abinest/api db:seed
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
| `pnpm changeset:version`            | Sürüm + CHANGELOG bump |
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
Tag akışı: `pnpm changeset` → `pnpm changeset:version` → commit → `pnpm release`.
[`.github/workflows/release.yml`](./.github/workflows/release.yml) `api` ve `panel` imajlarını GHCR'ye gönderir; ayrıca `packages/*` altındaki paketleri GitHub Packages'a yayınlar (tag ile paket sürümleri eşleşmezse job başlamadan fail olur).

Changesets, `@abinest/*` paketlerini birlikte bump eder. Root `package.json` `version` alanı tag kaynağıdır.

### Release

1. **Hazırlık:** `main` güncel ve working tree temiz olsun. `pnpm exec turbo run lint`, `pnpm typecheck` ve `pnpm test` geçmeli.
2. **Changeset ekle:** `pnpm changeset` çalıştır, değişen paketleri ve bump türünü (patch / minor / major) seç, özeti yaz. Oluşan `.changeset/*.md` dosyasını commit'le. Paketler tek grupta (`fixed`) olduğu için hepsi aynı sürüme çıkar.
3. **Sürümü yükselt:** `pnpm changeset:version` çalıştır. `packages/*`, `apps/*` ve `plugins/*` sürümleri ile `CHANGELOG.md` dosyaları güncellenir.
4. **Root sürümünü eşitle:** Root `package.json` `version` alanını Changesets bump etmez; elle aynı sürüme (`X.Y.Z`) çek. Tag bu alandan üretilir ve release workflow'u paket sürümleri tag ile eşleşmezse fail olur.
5. **Commit'le:** `git commit -am "Release X.Y.Z"`. Working tree temiz olmalı.
6. **Tag at ve push et:** `pnpm release` çalıştır. `X.Y.Z` tag'ini (başında `v` yok) oluşturur, `HEAD` ve tag'i `origin`'e gönderir.
7. **Workflow'u izle** (GitHub → Actions → Release):
   - `publish-packages`: sürümleri tag ile karşılaştırır, `packages/*` paketlerini GitHub Packages'a yayınlar.
   - `github-release`: paket yayınından sonra `CHANGELOG.md` notlarıyla GitHub Release'i oluşturur. Image onayını beklemez.
   - `build-and-push`: `docker-release` environment'ında onay bekler. **Review deployments** ile onaylayınca `api` ve `panel` imajları GHCR'ye gider.
8. **Doğrula:** Repo → Packages altında altı paketi, Releases altında `X.Y.Z` sürümünü ve onaydan sonra GHCR imajlarını kontrol et.

Hata olursa: yayınlanmış bir paket sürümü ezilemez, düzeltmeyi yeni bir patch sürümüyle çıkar. Job'ı yeniden çalıştırmak güvenlidir; zaten yayınlanmış sürümler atlanır.

---

## Paketleri kullanma

`packages/*` paketleri (`@abinest/contracts`, `logger`, `plugin-sdk-server`, `plugin-sdk-panel`, `cli`, `eslint-config`, `tsconfig`) GitHub Packages npm registry'sine yayınlanır (`https://npm.pkg.github.com`). Repo private olduğu için paketlere yalnız `abinest` org üyeleri erişir; GitHub Packages public paketlerde bile token ister.

1. `read:packages` yetkisi olan bir PAT (classic) oluşturun ve `GITHUB_TOKEN` ortam değişkenine koyun.
2. Projenizin `.npmrc` dosyasına ekleyin:

   ```
   @abinest:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
   ```

3. Kurun:

   ```bash
   pnpm add @abinest/plugin-sdk-server
   pnpm add @abinest/plugin-sdk-panel   # yalnız panel UI giriş noktası (`ui: true`) olan pluginler için
   pnpm add -D @abinest/cli
   ```

Scope satırı zorunludur: `@abinest/cli` bağımlılıkları (`@abinest/logger` vb.) de aynı registry'den çözülür.

### Plugin arşivi oluşturma (`abinest pack`)

`abinest build` server girişini (`src/index.ts`) bağımlılıklarıyla birlikte tek bir `dist/index.js` içine gömer. Yalnız Node.js yerleşik modülleri dışarıda kalır; bundle `node_modules` olmadan çalışır. Native addon (`.node`) desteklenmez. Source map `dist/index.js.map` olarak yazılır, minify yapılmaz.

`abinest build`, `watch` ve `pack` Prisma CLI'ı çağırmaz. Plugin kaynağı üretilmiş Prisma client'ını import ediyorsa `prisma generate --config prisma.config.ts` adımını plugin geliştiricisi build'den önce kendisi çalıştırır (örneğin `build` ve `dev` script'lerinin başında).

`plugin.json` içinde `engines.core` ve `engines.sdk` zorunludur. İkisi de geçerli bir semver aralığıdır (`^0.1.0`, `>=0.1.0 <1.0.0`, `*`). Eksik, boş ya da geçersiz bir aralık manifesti reddettirir: host plugin'i atlar, `abinest build`, `watch` ve `pack` hata verir. Manifest şeması `@abinest/contracts` içindeki `pluginManifestSchema`'dır.

Aralıklar uygulanır:

- **Host (launch):** `engines.core` host'un `@abinest/api` sürümüyle, `engines.sdk` host'ta kurulu `@abinest/plugin-sdk-server` sürümüyle karşılaştırılır. Bu kontrol boot'ta, `PATCH` ile enable'da ve reload'da yapılır. Sürümün yalnız `major.minor.patch` kısmı karşılaştırılır; `0.1.0-snapshot-…` sürümü `0.1.0` sayılır ve `^0.1.0`'ı karşılar. Uymayan bir plugin başlatılmaz ve uyarı loglanır (`engines.core ^0.2.0 is not satisfied by host core 0.1.0`). Persona kullanıcısı, şema ve worker oluşmaz. `plugin_installs` satırı ve `enabled` değeri korunur; listede `running: false` görünür. Host sürümü tam olarak `0.0.0` ise (workspace'te çalışan sürümsüz build) kontrol atlanır ve bir kez uyarı verilir.
- **CLI (`build`, `watch`, `pack`):** `engines.sdk`, plugin kökünden çözülen `@abinest/plugin-sdk-server` sürümüyle aynı kuralla karşılaştırılır. Uymazsa komut hata verir, `dist/` ve arşiv yazılmaz. SDK çözülemezse ya da sürümü `0.0.0` ise uyarı verilir ve build devam eder. CLI `engines.core`'u kontrol etmez.
- `*` her sürümü karşılar; uyumluluğu bilinçli olarak plugin yazarına bırakır.

```json
{
  "id": "hello",
  "version": "0.0.1",
  "engines": { "core": "^0.1.0", "sdk": "^0.1.0" }
}
```

`abinest pack` önce `abinest build` ile aynı build'i çalıştırır, sonra yayına hazır bir arşiv üretir. Build hata verirse arşiv yazılmaz.

```bash
abinest pack                  # <plugin>/out/hello-0.0.1.tgz
abinest pack --out ../dist    # arşivi başka bir klasöre yazar (yoksa oluşturur)
```

Arşiv adı `plugin.json` içindeki `<id>-<version>` değerinden gelir. İçerik manifest'e göre belirlenir ve dosyalar arşivin kökünde durur:

| Koşul           | Dosyalar                                                           |
| --------------- | ------------------------------------------------------------------ |
| her zaman       | `plugin.json`, `dist/index.js`, `dist/index.js.map`                |
| `ui: true`      | `dist/ui.js`, `dist/ui.css` (varsa)                                |
| `storage: true` | `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/**` |

Kaynak kod, `node_modules`, `package.json`, gizli dosyalar ve symlink'ler arşive girmez. Aynı dosya içeriği her işletim sisteminde aynı baytları üretir (dosya zamanı, izin ve sıra etkilemez).

Arşivin yanına `<id>-<version>.tgz.sha256` yazılır ve komut digest'i ekrana basar. Dosya `sha256sum` biçimindedir:

```bash
sha256sum -c hello-0.0.1.tgz.sha256   # hello-0.0.1.tgz: OK
```

Migration'ların kim tarafından uygulanacağı arşivi indirip kuran API değişikliğinin konusudur; `pack` yalnız migration dosyalarını taşır.

---

## Contracts

`@abinest/contracts` tek kaynaktır: istek ve yanıt Zod şemaları, `ErrorCode`, cursor sayfalama (`limit` / `cursor` / `sort` / `filter` → `{ data, nextCursor, hasMore }`).

Yeni bir DTO önce contracts'a eklenir. API ve panel oradan türetir.

---

## Geliştirme

- Yorumlar İngilizce. Kullanıcıya görünen metinler i18n üzerinden gider.
- Paketler arası bağımlılık `workspace:*`.
- Görevler kök script'lerle çalışır: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Secret commit edilmez.
- Cursor kuralları: `.cursor/rules/`.
