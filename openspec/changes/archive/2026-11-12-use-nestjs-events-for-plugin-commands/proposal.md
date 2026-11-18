# Proposal

## Why

The host slash-command listener is wired by hand with `PluginEventDispatcher.on` in the constructor; `MessagesModule` imports `PluginHostModule` for this bus. Nest's `@OnEvent` surface gives the same in-process, fire-and-forget contract with host-native DI and cuts messages' dependency on the plugin host type.

## What Changes

- `@nestjs/event-emitter` is added. `EventEmitterModule.forRoot` is opened with wildcard off.
- After commit, `MessagesService` publishes the `message.command` event with `EventEmitter2.emit` (no `emitAsync`).
- `PluginMessageCommandListener` listens to the same event with `@OnEvent`; the constructor `events.on` is removed. The listener's fire-and-forget and throw isolation stay the same as today's spec (the `201` does not wait for the handle, the API does not go down).
- `PluginEventDispatcher` and its spec are deleted. `MessagesModule` does not import `PluginHostModule`.
- The plugin SDK, `commands.register`, hello and the HTTP contracts do not change. Plugin code does not use Nest events.

Out of scope: `app.events` / `@OnEvent` for plugins, new domain events, waiting with `emitAsync`, a queue/outbox, panel, Prisma.

The database does not change. design.md shows the host emit/listen and the module graph with Mermaid.

## Capabilities

### New Capabilities

- None. This change adds no system behavior. `skip_specs: true` stays in `.openspec.yaml`. The existing `room-messages` command dispatch and `plugins` command registry requirements are kept.

### Modified Capabilities

- None.

## Impact

- `apps/api`: the `@nestjs/event-emitter` dependency; `EventEmitterModule` in `AppModule` (or equivalent); `MessagesService` / `PluginMessageCommandListener` wiring; `PluginEventDispatcher` is removed; `MessagesModule` drops the plugin host import.
- Tests: the dispatcher spec is deleted; the listener with a Nest `TestingModule` + emit; the `MessagesService` `EventEmitter2.emit` mock.
- No `@abinest/plugin-sdk-server`, `plugins/hello`, contracts, Prisma, panel or Bruno.
