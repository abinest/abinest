# Proposal

## Why

abitrack özellikleri çekirdeğe gömülü; onaylı bir eklentiyi vitrinden kurup proje bazında kapatmanın, sohbete veya API’ye host’un eklenti adını bilmeden yapışmanın yolu yok. Ayrı repolara çıkacak eklentiler `RoomView` import’una bağlanırsa platform ölmez.

## What Changes

- First-party eklenti iskeleti: `@app/plugin-sdk`, host registry, workspace glob `packages/plugins/*`. Katalog, derleme zamanı `plugin.json` listesidir (önceden tanımlı). Zip, imza, uzak mağaza, geliştirici portalı yok. Panel ve API eklenti bileşenini/adını view veya `AppModule` içinde import etmez; registry `register()` ile bağlar.
- Platform `ADMIN` `/plugins` vitrininden Install / Uninstall. Proje `ADMIN` proje detayında Enable / Disable. Kurulu eklenti varsayılan açık (satır yok = açık). Slot yalnızca `installed AND NOT disabled(project)`.
- Host Prisma (`public`): `PluginInstall`, `ProjectPluginDisable`, `PluginMigration`; `Message.pluginId` + `Message.pluginRef`. Create-only migration; backfill yok. Delta spec her kolon, unique, indeks, cascade ve eklenti SQL şemasını sayar.
- Eklenti verisi aynı Postgres instance ve aynı database, ayrı schema (`plugin_<id>`). Install host runner ile eklenti SQL uygular (`CREATE SCHEMA` + tablolar). Host `schema.prisma` eklenti modelleri taşımaz. Uninstall schema drop etmez.
- POC: Anket (`poll`). Composer format satırına Anket; `CHAT` oda (proje bağlı, arşivsiz) akışında kart; oy. Slash, mention, webhook, bot, dizin düğümü, Issue, GitHub yok. SDK bu slot adlarını rezerve eder, POC yalnızca `composer-actions` ve `message-type` doldurur.
- `design.md` zorunludur: Install→migrate→slot, anket create/vote ve registry bağını Mermaid ile gösterir.

**Non-goals:** Runtime bundle URL; üçüncü parti zip; `RoomKind` genişletme; Issue/sprint; slash/webhook/bot implementasyonu; schema DROP; PRIVATE/GROUP/ANNOUNCEMENT anket.

## Capabilities

### New Capabilities

- `plugins`: katalog, Install/Uninstall, proje enable/disable, host tabloları, SQL runner, SDK/registry slot sözleşmesi, admin vitrin, proje anahtarları.
- `poll-plugin`: `plugin_poll` şeması, anket oluşturma/oy, composer ve mesaj kartı, canlı oy güncellemesi.

### Modified Capabilities

- `workspace-rooms`: workspace oda GET `activePluginIds`.
- `room-messages`: mesaj `pluginId` / `pluginRef`.
- `message-composer`: format satırında plugin `composer-actions`.
- `panel-directory-shell`: `pluginId` olan satır plugin kartı; proje detay anahtarları.
- `realtime-room-events`: `poll.updated`.

## Impact

- `@app/plugin-sdk`, `@app/plugin-poll`, `@app/contracts` (plugin DTO, mesaj alanları, event, error code).
- `apps/api`: PluginsModule, poll module yükleme, runner, Bruno, test.
- `apps/api/prisma`: üç host model + Message alanları; poll tabloları host şemasında yok.
- `apps/panel`: registry, PluginSlot, `/plugins`, proje detay, composer/stream. Naive default tema; `themeOverrides` yok.
- `pnpm-workspace.yaml`: `packages/plugins/*`.
- `design.md` diyagramı olmadan apply yok.
