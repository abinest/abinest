# Tasks

## 1. Contracts: inline token module

- [x] 1.1 Add `markdown-it` (and `@types/markdown-it` as a dev dependency) to `@abinest/contracts` with `pnpm --filter @abinest/contracts add`, and verify `pnpm --filter @abinest/contracts build` succeeds
- [x] 1.2 Create `packages/contracts/src/messages/inline-token.ts`. It exports the grammar constants, `INLINE_TOKEN_KINDS`, `EVERYONE_MENTION_ID`, `serializeInlineToken`, the `inlineTokens` markdown-it plugin (registered before `link`, emitting `inline_token` for every grammar match), `extractInlineTokens` and `parseLeadingCommand`, as in design decision 1. Export it from the contracts index, and verify `pnpm --filter @abinest/contracts typecheck` passes
- [x] 1.3 Rebuild `parseMessageMentions` on `extractInlineTokens` in `mention.schema.ts`. Remove `serializeUserMention`, `findMentionMatches`, `EVERYONE_MENTION_TOKEN` and the old regexes, and update the module comment to the `<mention:id>` shape. Verify that `grep -rn "@<user:" packages apps --include=*.ts --include=*.vue` (excluding `node_modules` and `dist`) returns nothing
- [x] 1.4 Add `COMMAND_INVALID` (422) to `ErrorCode`, and add `commandCandidatesQuerySchema` (`q` trimmed, max 64, optional) and `commandCandidatesSchema` (`{ commands: { name, description: string | null }[] }`). Verify that `packages/contracts/test/errors/error-code.spec.ts` still passes
- [x] 1.5 Add `packages/contracts/test/messages/inline-token.spec.ts`. It covers every scenario in `message-inline-tokens`, the mention parse scenarios in `message-mentions` (duplicates, everyone, literal `@everyone`, legacy `@<user:..>`, code), and the `parseLeadingCommand` scenarios in `message-commands` (leading, no args, second token, mid-body, plain `/hello`, indented code, `\<` and `&lt;`). Verify with `pnpm --filter @abinest/contracts test`

## 2. Plugin SDK and command registry

- [x] 2.1 Add `description?: string` to `PluginCommand` in `packages/plugin-sdk-server/src/types.ts`, and `description: z.string().optional()` to `pluginRegistrationsSchema.commands[]` in `apps/api/src/plugins/worker/plugin-worker.protocol.ts`. Forward it in `plugin-worker.entry.ts` and the host commit path, and verify `pnpm exec turbo run typecheck --filter @abinest/api --filter @abinest/plugin-sdk-server` passes
- [x] 2.2 Make `PluginCommandRegistry` store `description`. Reject a blank or over-200-character trimmed description with `VALIDATION_FAILED`, and add `list()`. Extend `apps/api/test/plugins/plugin-command-registry.spec.ts` (description stored, blank rejected, list sorted input), and verify it passes
- [x] 2.3 Extend `apps/api/test/plugins/plugin-host.test.ts` so that a plugin registering a blank command description is not running and keeps no routes or commands (the "Blank description fails start" scenario). Verify with `pnpm --filter @abinest/api test:plugin-host`

## 3. API: mentions and command invocation

- [x] 3.1 Switch `apps/api/src/messages/message-mentions.ts` to the new `parseMessageMentions`, and update `apps/api/test/messages/message-mentions.spec.ts` and `messages.service.spec.ts` fixtures from `@<user:id>` / `@everyone` to `<mention:id>` / `<mention:everyone>`. Add cases for the literal `@everyone` and code-span scenarios, and verify `pnpm --filter @abinest/api test` passes
- [x] 3.2 Add `messages/message-create-guards.ts` (`MessageCreateGuards` with `register` and `assertCanCreate`, exported from `MessagesModule`) and `messages/message-events.ts` (`MESSAGE_CREATED_EVENT`, `MessageCreatedEvent`). Make `MessagesService.create` run the guards before any transaction and `emitAfterCommit` emit `MESSAGE_CREATED_EVENT` for every committed create, removing the `fixme`, the `PluginHostModule` import and every `plugins/` import from `messages/`. Verify `apps/api/test/messages/messages.module.spec.ts` passes unchanged and a `messages.service.spec.ts` case shows a throwing guard blocks the create and a plain create emits `message.created`
- [x] 3.3 Add `plugins/plugin-command.guard.ts` (`PluginCommandGuard`: leading command, BOT exemption, room kind, registry lookup, `COMMAND_INVALID`), register it in `PluginsModule`, and verify with `apps/api/test/plugins/plugin-command.guard.spec.ts` covering the unknown, private, announcement-reply, mid-body, bot and plain-body scenarios in `message-commands`
- [x] 3.4 Make `PluginMessageCommandListener` handle `MESSAGE_CREATED_EVENT`, parse the leading command itself, and skip bodies without one, keeping the BOT, room-kind and `lookup` guards. Delete `plugin-events.ts`, `plugin-slash-command.ts` and `apps/api/test/plugins/plugin-slash-command.spec.ts`, update `plugin-message-command.listener.spec.ts` (including a plain-body and a mid-body case that dispatch nothing), and verify with `pnpm --filter @abinest/api test`

## 4. API: command candidates endpoint

- [x] 4.1 Add `ListCommandCandidatesDto` and a `PluginCommandSearchController` in `PluginsModule` serving `GET rooms/:id/command/search` per design decision 5, reusing `loadVisibleRoom`, with no change to `RoomsModule` or `RoomsService`. Verify with a controller spec covering the empty query, prefix filter, non-dispatching room, hidden room `404` and anonymous `401` scenarios
- [x] 4.2 Add `bruno/rooms/command-search.bru`, mirroring `mention-search.bru` with `{{baseUrl}}`, `{{accessToken}}` and an example `q`. Verify that the request path and query match the controller route

## 5. Panel: renderer and previews

- [x] 5.1 Replace the mention inline rule in `renderMessageMarkdown.ts` with the contracts `inlineTokens` plugin and one `inline_token` render rule (mention slot, command slot, unknown kind as escaped source). Rename `data-message-mention` to `data-message-token`, drop the `user:` href guard, and verify `pnpm --filter @abinest/panel typecheck` passes
- [x] 5.2 Update `MessageBody.vue` to fill command slots with an inert Naive UI `NTag` reading `/<name>`, keeping the mention tag and person-profile behaviour unchanged. Verify with `pnpm --filter @abinest/panel typecheck` and lint
- [x] 5.3 Rewrite `firstLineMessagePreview` in `apps/panel/src/lib/message-preview.ts` per design decision 7, and add `apps/panel/test/lib/message-preview.spec.ts` (mention label and fallback, everyone, command, unknown kind, truncation). Verify with `pnpm --filter @abinest/panel test`

## 6. Panel: editor and command popover

- [x] 6.1 Update `messageMention.ts` so that the tokenizer matches `<mention:...>` and `renderMarkdown`/`renderText` use `serializeInlineToken` and `<mention:everyone>`. Update the comments that name `@<user:id>`, and verify `pnpm --filter @abinest/panel typecheck` passes
- [x] 6.2 Add `apps/panel/src/components/rooms/messageCommand.ts` (inline atom node, `<command:name>` tokenizer and serializer, `/` suggestion with the start-of-empty-field `allow` rule) and `CommandSuggestionList.vue`, following `MentionSuggestionList.vue` with Naive UI components. Add `roomsApi.commandSearch` with the contracts schemas, and verify typecheck and lint pass
- [x] 6.3 Add the `commandsEnabled` prop to `RichMessageField.vue`, register the command extension, and widen the Enter guard to any open suggestion menu. In `MessageStream.vue`, pass `commandsEnabled` true only for a `CHAT`/`GROUP` compact composer that is not editing. Verify with `pnpm --filter @abinest/panel typecheck` and lint
- [x] 6.4 Add en and tr locale strings for `errors.COMMAND_INVALID`, the command popover empty state and the hint. Verify that `apps/panel/test/lib/locales.spec.ts` passes
- [x] 6.5 Add `apps/panel/test/lib/markdown-escape.spec.ts`. It serializes a StarterKit document whose paragraph text is `<mention:u1>` through `@tiptap/markdown` and asserts that the output has no raw `<mention:`, and that the same text inside a code mark stays raw. This pins the TipTap behaviour that the "Escaped text is not a token" requirement relies on. Verify with `pnpm --filter @abinest/panel test`

## 7. Release and docs

- [x] 7.1 Add changesets in `.changeset/` for `@abinest/contracts` (inline token module replaces the mention helpers, new error code and candidate schemas) and `@abinest/plugin-sdk-server` (`PluginCommand.description`, token-based invocation). Verify that the files exist and name both packages
- [ ] 7.2 Run `pnpm exec turbo run lint typecheck test build` for the touched packages, and verify that it exits 0
- [x] 7.3 Update the `abinest/docs` pages for token-based commands and mentions: `plugins/quickstart.md` (invoke via the `/` popover, not typed `/hello`), `plugins/server/define-plugin.md` (`commands.register` `description`, the leading-token invocation, and `<mention:id>` in `messages.send` bodies), and `guide/concepts.md` (mentions and slash commands rows). If the docs repo is not available in the session, open an `abinest/docs` issue listing these pages. Verify that the pages or the issue exist

## Workflow follow-up

- Archive the change after review. Confirm that the changesets exist and that the docs pages were updated or an issue was opened.
