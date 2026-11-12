# Proposal

## Why

Birinci parti eklentilerin kendi kalıcı verisi yok; AppCtx yalnızca log, route, komut ve `messages.send` veriyor. Hello `/hello` çağrılarını kaydedemiyor. Host `schema.prisma`’ya model eklemek eklentiyi çekirdek migration tarihine bağlar; aynı `public` içinde eklenti tablosu da çekirdek `migrate dev` drift’ine yol açar.

## What Changes

- `plugin.json` opsiyonel `storage` boolean alır (yok = `false`). Host `schema.prisma`’ya eklenti modeli yazılmaz. Eklenti Prisma projesi (`prisma/schema.prisma`, `prisma.config.ts`, `prisma/migrations`) `storage: true` iken gerekir.
- Tablolar Postgres schema `plugin_<id>` içinde yaşar (`-` → `_`). Çekirdek `_prisma_migrations` ile çarpışmaz; `public`’te eklenti tablosu yoktur.
- `storage: true` olan enabled plugin `start` olmadan hemen önce host `CREATE SCHEMA IF NOT EXISTS` (Prisma Client bunu ifade edemez) ve `db.migrate: true` geçer. Eklenti `start` içinde SDK `runPrismaMigration` ile `prisma migrate deploy` çalıştırır. `storage` yok/`false` → schema yok, `migrate: false`. Helper veya schema create fail → start throw / start yok, API ayakta. Hot reload `migrate: false` geçer. Disable şemayı silmez.
- AppCtx `db: { url, schema, migrate }` ve `root`. Host schema’lı connection string verir. Eklenti kendi generate ettiği `PrismaClient` ve `PrismaPg`’yi kurar. `process.env.DATABASE_URL` eklenti API’si değildir.
- `abitrack build` / `watch` önce `prisma generate` (`provider = "prisma-client"`, OS query-engine yok). Create-only: `abitrack migrate --create-only`. SQL elle yazılmaz.
- Hello kanıtı: `"storage": true`, `HelloCall` tablosu. `/hello` bir satır yazar (string `roomId` / `messageId` / `userId`, çekirdek FK yok). Session `GET /calls` son kayıtları döner. Mevcut `/ping` ve persona send durur.
- **Veritabanı:** Çekirdek Prisma modeli yok, backfill yok. Hello’nun `HelloCall` alanları ve `plugin_hello` schema’sı delta spec’te sayılır. design.md host migrate/start akışını Mermaid ile gösterir.

Kapsam dışı: KV, çekirdek şemaya gömme, uninstall/DROP SCHEMA, çekirdek FK / `tables.external`, `PluginInstall` hata kolonu, panel, process-split RPC, runtime `PrismaPg` paylaşımı.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `plugins`: Manifest `storage`, eklentiye özel Postgres schema + Prisma migrate/generate, AppCtx `db`, hello `HelloCall` kaydı ve `GET /calls`.

## Impact

- `@app/plugin-sdk-server`: AppCtx `db` + `root`, manifest `storage`, `runPrismaMigration`.
- `@app/plugin-bundler`: generate + `migrate --create-only`; adapter/`pg` esbuild external.
- `apps/api`: start öncesi schema create; ctx’e url/schema/migrate + root. Çekirdek migration yok.
- `plugins/hello`: Prisma projesi, `HelloCall`, komut persist, `GET /calls`, `@prisma/adapter-pg`.
- Bruno `bruno/plugins` hello-calls. Panel yok.
