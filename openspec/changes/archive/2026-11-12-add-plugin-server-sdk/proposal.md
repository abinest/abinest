# Proposal

## Why

API birinci parti eklentileri aynı process içinde, dar bir `ctx` ile yükleyecek bir host’a sahip değil. Nest modülü veya ayrı process olmadan, diskteki `/plugins` paketlerini derleyip boot’ta ayağa kaldırmak, admin’in restart’sız açıp kapatması ve session’lı HTTP kapısından kanıtlamak gerekiyor.

## What Changes

- `@abinest/plugin-sdk-server` (yazar + host) ve `@abinest/plugin-cli` (`build`) paketleri eklenir. Ayrı `plugin-contracts` paketi yok.
- Eklentiler `packages/` değil `/plugins` altında yaşar. Workspace’e `plugins/*` glob’u eklenir.
- `plugin.json` yalnızca `id` + `version`; giriş her zaman `dist/index.js`; default export `definePlugin` (`start` zorunlu, `stop` opsiyonel).
- Host aynı Node process’te yükler (sandbox/RPC yok). Plugin Nest/Prisma import etmez; tek kapı AppCtx / ReqCtx.
- HTTP: boot’ta Nest gateway `/api/v1/ext/:pluginId/*`; plugin `ctx.routes.register` ile Map’e yazar. Session route’larda `ReqCtx.auth.user` mevcut `SessionGuard` / `SessionService` kimliğidir (`AuthUser`).
- **Veritabanı:** Prisma `PluginInstall` → `plugin_installs` (`id`, `pluginId` unique, `enabled` default true, `createdAt`, `updatedAt`). `runtimeStatus`, version, checksum, User FK yok. Migration create-only üretilir; backfill yok.
- Boot `/plugins` tarar, geçerli manifest’leri upsert eder, `enabled` olanları `start` eder. ADMIN `GET /api/v1/plugins` ve `PATCH /api/v1/plugins/:pluginId` `{ enabled }`.
- Kanıt eklentisi `/plugins/hello`: session `GET /ping` → `{ userId }`.
- Çalışma ağacındaki eski plugin paketleri (`packages/plugin-*`), eski `bruno/plugins` uçları ve onlarla çelişen kalıntılar bu ince yüzeye göre silinir veya değiştirilir.

Kapsam dışı: UI SDK, publish/registry, child process, sandbox, KV, path param, public mutation, panel ekranı, serbest (prefix’siz) route, `provide`.

## Capabilities

### New Capabilities

- `plugins`: Birinci parti sunucu eklentilerinin manifest’i, in-process host, kalıcı enable kaydı, admin aç/kapa ve `/ext/<pluginId>` HTTP kapısı.

### Modified Capabilities

- Yok. `auth-session` cookie oturumu değişmez; gateway session’ı mevcut `SessionService` ile yeniden uygular.

## Impact

- Prisma: `plugin_installs` tablosu (yukarıdaki kolonlar). Delta spec her şema alanını sayar.
- `@abinest/contracts`: plugin liste/patch şemaları, `PLUGIN_NOT_FOUND`.
- `packages/plugin-sdk-server`, `packages/plugin-cli`, `plugins/hello`.
- `apps/api`: plugins feature modülü, gateway, boot reconcile, Bruno `bruno/plugins`.
- `pnpm-workspace.yaml`: `plugins/*`. Panel UI yok. design.md host/gateway akışını Mermaid ile gösterir.
