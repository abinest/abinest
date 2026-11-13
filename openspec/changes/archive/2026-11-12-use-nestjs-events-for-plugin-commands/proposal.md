# Proposal

## Why

Host slash-komut dinleyicisi constructor’da elle `PluginEventDispatcher.on` ile bağlanıyor; `MessagesModule` bu bus için `PluginHostModule` import ediyor. Nest’in `@OnEvent` yüzeyi aynı in-process, fire-and-forget sözleşmesini host-native DI ile verir ve messages’ın plugin host tipine bağımlılığını keser.

## What Changes

- `@nestjs/event-emitter` eklenir. `EventEmitterModule.forRoot` wildcard kapalı açılır.
- `MessagesService` commit sonrası `message.command` event’ini `EventEmitter2.emit` ile yayınlar (`emitAsync` yok).
- `PluginMessageCommandListener` aynı event’i `@OnEvent` ile dinler; constructor `events.on` kalkar. Listener fire-and-forget ve throw izolasyonu bugünkü spec’le aynı kalır (`201` handle’ı beklemez, API düşmez).
- `PluginEventDispatcher` ve spec’i silinir. `MessagesModule` `PluginHostModule` import etmez.
- Plugin SDK, `commands.register`, hello ve HTTP sözleşmeleri değişmez. Plugin kodu Nest event kullanmaz.

Kapsam dışı: plugin’e `app.events` / `@OnEvent`, yeni domain event’ler, `emitAsync` ile bekleme, kuyruk/outbox, panel, Prisma.

Veritabanı değişmez. design.md host emit/listen ve modül grafını Mermaid ile gösterir.

## Capabilities

### New Capabilities

- Yok. Bu değişiklik sistem davranışı eklemez. `.openspec.yaml` içinde `skip_specs: true` durur. Mevcut `room-messages` komut dispatch ve `plugins` komut registry gereksinimleri korunur.

### Modified Capabilities

- Yok.

## Impact

- `apps/api`: `@nestjs/event-emitter` bağımlılığı; `AppModule` (veya eşdeğeri) `EventEmitterModule`; `MessagesService` / `PluginMessageCommandListener` wiring; `PluginEventDispatcher` kaldırılır; `MessagesModule` plugin host import’unu bırakır.
- Testler: dispatcher spec silinir; listener Nest `TestingModule` + emit; `MessagesService` `EventEmitter2.emit` mock’u.
- `@abinest/plugin-sdk-server`, `plugins/hello`, contracts, Prisma, panel, Bruno yok.
