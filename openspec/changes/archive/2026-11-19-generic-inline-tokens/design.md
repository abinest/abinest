# Design

## Context

See proposal.md (Why) for motivation. These facts about the current code shape the approach:

- The token regex `@<user:([^>\s]+)>` is written out separately in five places:
  - `packages/contracts/src/messages/mention.schema.ts` (`parseMessageMentions`, `findMentionMatches`, `serializeUserMention`)
  - `apps/api/src/messages/message-mentions.ts`, through `parseMessageMentions`
  - the markdown-it inline rule in `apps/panel/src/components/rooms/renderMessageMarkdown.ts`
  - the TipTap `markdownTokenizer` in `apps/panel/src/components/rooms/messageMention.ts`
  - `apps/panel/src/lib/message-preview.ts`

  Only the renderer and the editor know about markdown context. The API regex also matches inside code.
- `@tiptap/markdown` already serializes text outside code with `encodeHtmlEntities`, which turns `<` into `&lt;`. Text inside a code mark or a code block is written raw. So typed token text outside code never reaches the body as a raw `<`. Inside code it does, and only a code-aware tokenizer can ignore it there.
- `MessagesService.emitAfterCommit` emits `MESSAGE_COMMAND_EVENT` for every create, with a `fixme`, and `MessagesService` imports the constant from `plugins/`. `PluginMessageCommandListener` then re-parses the body with `parseSlashCommand`.
- A repo rule (`apps/api/test/messages/messages.module.spec.ts`) keeps `MessagesModule` free of `PluginHostModule`. The messages layer handles the controller and SQL only and must hold no host-specific logic, now or later. `PluginsModule` imports `MessagesModule`, so the plugin side may depend on messages, never the reverse.
- The persona send path (`MessagesService` plugin send) parses mentions too, and its author is a `BOT` user.

## Goals / Non-Goals

**Goals:**
- One tokenizer, owned by `@abinest/contracts`. The API index, the API command detection, the panel renderer and the editor round trip all classify the same body the same way.
- Adding a future kind means one entry in contracts plus a render rule, with no new regex.

**Non-Goals:**
- API-side text previews (`bodyPreview` for `replyTo` and search) keep returning the raw first line, tokens included, as they do today for `@<user:..>`.
- No argument schema, autocomplete for command args, or per-room command permissions.
- No plugin-defined token kinds.
- No reading of the legacy `@<user:id>` / `@everyone` forms.

## Decisions

### 1. The tokenizer is a markdown-it plugin in contracts

Contracts exports an `inlineTokens` markdown-it plugin plus pure helpers. The helpers run a module-level markdown-it instance configured like the renderer: `html: false`, `linkify: false`, and the same disabled block rules.
- `extractInlineTokens(body)` walks the parsed inline tokens and returns `{ kind, id }[]` in order.
- `parseMessageMentions(body)` keeps its current result shape, `{ userIds, hasEveryone }`, and is rebuilt on top of `extractInlineTokens`.
- `parseLeadingCommand(body)` returns `{ name, args } | undefined`. A command is leading when the first block is a paragraph and the first inline child of that paragraph is a `command` token. `args` is `body.trimStart()` with the token's source text removed, then trimmed.
- `serializeInlineToken(kind, id)` builds a token. `INLINE_TOKEN_KINDS` lists the known kinds and `EVERYONE_MENTION_ID` is `"everyone"`.

The inline rule only fires on a raw `<` and matches `^<([a-z][a-z0-9-]{0,31}):([A-Za-z0-9_-]{1,128})>`. It is registered before `link`, which also puts it before `autolink`. Without that order, `<mention:u1>` would be read as a CommonMark autolink with scheme `mention`. The rule emits a single `inline_token` token for every kind that matches the grammar, known or not, so every consumer sees the same thing. `\<` is consumed earlier by markdown-it's `escape` rule, and `&lt;` never starts with `<`. That is how escaped text stays text.

*Alternatives:*
- **A hand-written code-aware scanner.** It would have no new dependency, but it would drift from CommonMark on backtick runs, indented code inside lists, and similar edge cases. The renderer would then disagree with the index, and that disagreement is the bug this change exists to fix.
- **Keep regex in the API and accept the code inconsistency.** The user rejected this: typed or code text must never take effect.

*Cost:* `markdown-it` becomes a runtime dependency of `@abinest/contracts`, and the API gains it through contracts. Bundlers that import other contracts modules tree-shake it away.

### 2. The renderer maps token kinds to slots

`renderMessageMarkdown.ts` drops its own mention rule. It uses the contracts plugin and adds one renderer rule for `inline_token`:
- `mention`: the existing mention slot. Kind `EVERYONE` when id is `everyone`, otherwise `USER` with the label from the message's mention views and the id as fallback.
- `command`: a new slot type that `MessageBody.vue` fills with an inert Naive UI `NTag` reading `/<name>`.
- Unknown kinds: `escapeHtml(source)`.

`MessageMentionMeta` becomes a token meta with a `COMMAND` variant, and `data-message-mention` is renamed to `data-message-token`. The ad-hoc `user:` href guard in `link_open` is removed.

### 3. The editor uses two atom nodes and two suggestions

- **Mention.** The mention extension's `markdownTokenizer` matches `<mention:...>`. `renderMarkdown` emits `serializeInlineToken("mention", id)`, and the everyone atom serializes as `<mention:everyone>`. marked never runs inline tokenizers inside code spans or code blocks, so editor parsing matches the shared tokenizer.
- **Command.** A new inline atom node, `messageCommand` in `messageCommand.ts`, parses and serializes `<command:name>` and renders `/name`. Its suggestion uses char `/` and `pluginKey` `messageCommand`. Its `allow` callback requires `commandsEnabled`, and the suggestion range must start at position 1 of a document whose first paragraph has no text before the `/`. `CommandSuggestionList.vue` follows the `MentionSuggestionList.vue` pattern and shows name and description.
- **Typed text.** Nothing new is needed: `@tiptap/markdown` encodes `<` outside code. A panel unit test pins this, so a TipTap upgrade that stops encoding fails CI.

`RichMessageField.vue` gains a `commandsEnabled` prop. `MessageStream.vue` passes true only for a `CHAT` or `GROUP` room's compact composer when it is not in edit mode. The Enter guard that today checks `mentionMenuOpen` now checks whether any suggestion menu is open.

### 4. The messages layer exposes generic hooks; the plugin layer owns command logic

`messages/` gains two host-agnostic extension points and no knowledge of commands:
- `MessageCreateGuards`: an injectable in `MessagesModule` (exported) holding registered guards. A guard is `assertCanCreate({ userId, room: { id, kind }, body })` and may throw. `MessagesService.create` runs all guards before any transaction, for every create path. The persona send path and the patch path do not run guards.
- `MESSAGE_CREATED_EVENT` (`message.created`, payload `{ room, message }`) lives in `messages/message-events.ts` and is emitted after every committed create. This replaces `MESSAGE_COMMAND_EVENT` and resolves the `fixme`. `plugins/plugin-events.ts` is removed.

`plugins/` owns everything about commands:
- `PluginCommandGuard` registers itself in `MessageCreateGuards`. It calls `parseLeadingCommand`; with a leading command it loads the author's role, returns for `BOT`, and throws `COMMAND_INVALID` when the room kind is not `CHAT`/`GROUP` or the registry has no such name.
- `PluginMessageCommandListener` handles `MESSAGE_CREATED_EVENT`: it calls `parseLeadingCommand` itself, skips a body with no leading command, then keeps the BOT, room-kind and `lookup` guards before invoking the handle.

```mermaid
sequenceDiagram
    participant P as Panel composer
    participant C as MessagesController
    participant S as MessagesService
    participant G as MessageCreateGuards
    participant PG as PluginCommandGuard (plugins)
    participant DB as Prisma tx
    participant E as event bus
    participant L as PluginMessageCommandListener (plugins)
    participant W as plugin worker

    P->>C: POST /rooms/:id/messages { body: "<command:hello> hi" }
    C->>S: create(user, roomId, dto)
    S->>G: assertCanCreate({ userId, room, body })
    G->>PG: assertCanCreate
    PG->>PG: parseLeadingCommand, BOT exemption, room kind, registry.lookup
    alt invalid leading command
        PG-->>S: throw COMMAND_INVALID (422)
    else valid or no leading command
        S->>DB: transaction: parse mentions, validate, insert message + MessageMention rows
        DB-->>S: committed message
        S-->>C: message (response does not wait)
        S->>E: emit MESSAGE_CREATED_EVENT { room, message }
        E->>L: handle (async)
        L->>L: parseLeadingCommand, skip BOT / non CHAT-GROUP
        L->>W: handle({ name, args, roomId, messageId, userId })
    end
```

*Alternatives:*
- **`MessagesModule` imports `PluginHostModule`.** Rejected by the existing rule: the messages layer must not carry host logic.
- **A route interceptor for the check.** The messages controller would have to reference plugin code to apply it.

### 5. Command candidates are served by the plugin layer

- `PluginCommandRegistry` stores `description` and gains `list(): { name, description | null }[]`.
- A `PluginCommandSearchController` in `PluginsModule` serves `GET rooms/:id/command/search`. It calls the existing `loadVisibleRoom` (which gives the 404), returns `[]` for room kinds other than `CHAT` and `GROUP`, otherwise filters by case-insensitive name prefix, sorts by name and takes 20.
- `RoomsModule` and `RoomsService` are not touched.
- Contracts gets `commandCandidatesQuerySchema` and `commandCandidatesSchema`. Bruno gets `bruno/rooms/command-search.bru`.
- This is all in-memory. No Prisma query is needed beyond room visibility.

### 6. The SDK and the worker protocol carry `description`

- `PluginCommand` gains `description?: string`.
- `pluginRegistrationsSchema.commands[]` gains `description: z.string().optional()`.
- `PluginCommandRegistry.register` rejects a description that is blank or over 200 characters after trimming, with `VALIDATION_FAILED`. The existing all-or-none commit then fails `start`.

### 7. Display previews

`firstLineMessagePreview` replaces tokens by matching the contracts grammar regex on the raw line:
- a mention becomes `@label`, falling back to the id
- `everyone` becomes `@everyone`
- a command becomes `/name`
- an unknown kind keeps its source text

Previews are display-only, so they do not need to be code-aware.

## Risks / Trade-offs

- [A TipTap upgrade stops HTML-encoding `<` in text] → A panel unit test serializes typed `<mention:u1>` and asserts that the output holds no raw token.
- [markdown-it in contracts increases the API and plugin bundle size] → It is only pulled in where the token module is imported. Plugins do not import it unless they use the helpers.
- [Plugins or scripts posting bodies with the old `@<user:id>` form silently stop mentioning] → The docs pages and the SDK changeset note the token change. Contracts exports `serializeInlineToken` for plugin authors.
- [A command is validated at create but its plugin stops before dispatch] → The listener re-checks with `lookup`, and the message stays persisted as a chip. This matches the existing "handle failure does not roll back" rule.
- [Development bodies with the legacy forms show raw text] → Accepted by the user, since the project is pre-release.

## Migration Plan

- No database migration and no backfill. `MessageMention` rows stay as they are.
- Ship contracts, API and panel together. Add changesets for `@abinest/contracts` (token module replaces mention helpers) and `@abinest/plugin-sdk-server` (`PluginCommand.description`).
- Rollback is a code revert. Bodies written with the new tokens would then render as raw text under the old code, which is acceptable in development.

## Manual verification

- In a chat room, type `/` in an empty composer. Pick `hello` and send `there`. The stream shows a `/hello` chip and hello replies.
- Type `/hello` by hand and send. Nothing dispatches.
- Type `@`, pick a participant and `@everyone`, and send. Both render as tags, the participant tag opens the person dialog, and `@everyone` stays inert.
- Type `<mention:someid>` as plain text and send. It shows as text.
- Put `<mention:someid>` inside inline code. It shows as code and nobody is notified.
- In a private room, `/` and `@` open no popover.
- Edit a message that starts with a command chip. The chip survives, and `/` opens nothing.
