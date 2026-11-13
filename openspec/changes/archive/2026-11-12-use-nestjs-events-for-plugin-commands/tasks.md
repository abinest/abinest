# Tasks

## 1. Nest EventEmitter module

- [x] 1.1 Add `@nestjs/event-emitter` with `pnpm --filter @abinest/api add` and import `EventEmitterModule.forRoot({ wildcard: false })` in `AppModule`. Verify `apps/api/package.json` lists the dependency and `app.module.ts` registers that `forRoot` call (wildcard false, not `emitAsync` config).

## 2. Host listener

- [x] 2.1 Replace `PluginMessageCommandListener` constructor `events.on` with `@OnEvent(MESSAGE_COMMAND_EVENT, { async: true })` on the handle (leave `suppressErrors` default). Rewrite `plugin-message-command.listener.spec.ts` to `Test.createTestingModule` + `EventEmitterModule.forRoot({ wildcard: false })` + `compile()` + `init()`, then `EventEmitter2.emit`. Verify the spec still covers chat `/hello` dispatch, skip for private/BOT/unknown slash, and a thrown handle does not throw from `emit`.

## 3. Messages emit and dispatcher removal

- [x] 3.1 Inject `EventEmitter2` from `@nestjs/event-emitter` into `MessagesService` and publish `MESSAGE_COMMAND_EVENT` with `emit()` (not `emitAsync`) from `emitAfterCommit`. Point the service spec mock at `emit`. Verify the chat-create spec still asserts one `message.command` payload `{ room, message }` and the `/hello` spec can still drive `createForPlugin` from that `emit` mock.
- [x] 3.2 Delete `plugin-event-dispatcher.ts` and `plugin-event-dispatcher.spec.ts`. Stop providing/exporting it from `PluginHostModule`. Drop `PluginHostModule` from `MessagesModule` imports. Keep `PluginMessageCommandListener` as a `PluginHostModule` provider. Verify the repo has no `PluginEventDispatcher` references and `MessagesModule` metadata no longer lists `PluginHostModule`.

## 4. Touched-package checks

- [x] 4.1 Run lint, typecheck, tests, and build for `@abinest/api`. Verify they pass for this change.

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
