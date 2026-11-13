# Design: use-nestjs-events-for-plugin-commands

## Context

See proposal.md for motivation. Observable slash-command behavior stays in main `room-messages` and `plugins` specs (no delta). Prisma Client only. No new HTTP routes.

Today `MessagesService.emitAfterCommit` calls `PluginEventDispatcher.emit("message.command", { room, message })`. `PluginHostModule` owns that dispatcher and `PluginMessageCommandListener`, which subscribes in its constructor. `MessagesModule` imports `PluginHostModule` only to inject the dispatcher. `PluginsModule` still imports `MessagesModule` for `createForPlugin` via `PluginMessageGateway`. Dispatcher `emit` is fire-and-forget (`Promise.resolve().then` + per-handler `catch`).

`plugin-events.ts` already names the event `MESSAGE_COMMAND_EVENT` (`"message.command"`) and the payload `{ room, message }`.

## Goals / Non-Goals

**Goals:**

- Replace the custom dispatcher with Nest `@nestjs/event-emitter` on the host only.
- Keep create HTTP from waiting on command handle; keep a thrown handle from failing the response or the process.
- Drop `MessagesModule` → `PluginHostModule` so messages emit a domain event and the host listens.

**Non-Goals:**

- Plugin AppCtx event API or `@OnEvent` inside plugin entries.
- Additional domain events, wildcards, `emitAsync`, or a durable queue.
- Changing slash parse, BOT skip, room-kind filters, or `commands.register`.

## Decisions

### Implementation overview

```mermaid
flowchart LR
  subgraph messages [MessagesModule]
    MS[MessagesService]
  end
  subgraph bus [EventEmitter2]
    Ev["message.command"]
  end
  subgraph host [PluginHostModule]
    L[PluginMessageCommandListener]
    R[PluginCommandRegistry]
  end
  MS -->|"emit()"| Ev
  Ev -->|"@OnEvent async true"| L
  L --> R
```

```mermaid
sequenceDiagram
  participant Member
  participant Api as MessagesService
  participant Bus as EventEmitter2
  participant L as PluginMessageCommandListener
  participant Hello

  Member->>Api: POST message /hello
  Api->>Api: commit
  Api->>Bus: emit message.command
  Api-->>Member: 201 member message
  Bus-->>L: @OnEvent async
  L->>L: kind CHAT/GROUP, author not BOT, parse slash
  L->>Hello: command.handle
  Hello->>Api: createForPlugin
```

### Nest EventEmitter as the host bus

Add `@nestjs/event-emitter` with the package manager (`pnpm --filter @abinest/api add @nestjs/event-emitter@^3.0.0`). Pin the Nest 11 CJS line (`^3.1.0`); latest v12 is ESM-only and Jest unit tests cannot `require` it. Import `EventEmitterModule.forRoot({ wildcard: false })` in `AppModule` so `EventEmitter2` is global and `MessagesModule` does not import `PluginHostModule`.

Keep `plugin-events.ts`. `MessagesService` injects `EventEmitter2` from `@nestjs/event-emitter` and calls `emit(MESSAGE_COMMAND_EVENT, payload)` inside `emitAfterCommit` (same place as today). Do not use `emitAsync`.

`PluginMessageCommandListener` drops constructor `events.on`. Decorate the existing handle:

```ts
@OnEvent(MESSAGE_COMMAND_EVENT, { async: true })
```

Leave `suppressErrors` at the Nest default (`true`). `{ async: true }` plus sync `emit()` matches today’s “do not wait, log and swallow handler errors.”

Rejected alternatives:

- Keep `PluginEventDispatcher` — one subscriber, but messages still depend on plugin host types.
- `emitAsync` — would wait for the handle and violate the create-response spec.
- `EventEmitterModule.forRoot` only on `PluginHostModule` — works if global, but `AppModule` is the documented Nest registration site and avoids depending on PluginsModule init order.

### Delete the custom dispatcher

Remove `plugin-event-dispatcher.ts`, its spec, `PluginHostModule` provider/export, and `MessagesModule`’s `PluginHostModule` import. `PluginHostModule` still provides `PluginMessageCommandListener` so Nest discovers `@OnEvent`. `PluginsModule` still imports `MessagesModule` + `PluginHostModule`; `PluginMessageGateway` still injects `createForPlugin`.

Plugin SDK and hello stay unchanged.

### Tests

- Delete `plugin-event-dispatcher.spec.ts`.
- Listener spec: `Test.createTestingModule` with `EventEmitterModule.forRoot({ wildcard: false })`, real `PluginCommandRegistry`, prisma mock. `compile()` then `init()` so Nest registers `@OnEvent`. Emit via `EventEmitter2.emit` and flush microtasks as today.
- `MessagesService` spec: replace the dispatcher mock with `{ emit: jest.fn() }` typed as `EventEmitter2`. Existing “emits message.command after a chat create” and `/hello` → `createForPlugin` cases stay.

## Risks / Trade-offs

- **[Risk]** Someone later switches the create path to `emitAsync` or drops `{ async: true }`. → Mitigation: tasks and this design require `emit()` + `{ async: true }`; existing room-messages tests still assert the HTTP result is the member message.
- **[Risk]** A throwing listener with `suppressErrors: false` becomes an unhandled rejection on `emit()`. → Mitigation: do not set `suppressErrors: false`.
- **[Risk]** Global bus lets any Nest provider emit or listen to `message.command`. → Mitigation: `wildcard: false`; do not add other event names in this change.
- **[Trade-off]** Process-wide EventEmitter2 for a single plugin event. Accepted to get Nest DI and drop the messages → plugin-host import.

## Migration Plan

1. Deploy API with the new dependency. No migration, no env, no client change.
2. Rollback: revert the API release. In-process bus only; nothing persisted.

## Open Questions

None that change the approach or tasks.

## Manual verification

After deploy, a member posting `/hello` in a CHAT room still gets their own message immediately and the Hello persona reply still arrives live. Disable hello and `/hello` stays a plain message. Browser sign-off is not implementation work.
