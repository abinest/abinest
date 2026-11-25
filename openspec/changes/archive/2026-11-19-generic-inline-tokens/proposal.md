# Proposal

## Why

Message bodies carry special inline references in three unrelated shapes: `@<user:id>`, the literal `@everyone`, and a plain-text `/name args` prefix for plugin commands. Each shape has its own regex, copied into contracts, the API, the markdown renderer, the TipTap editor and the preview helper. The API regex also ignores markdown context, so a token inside a code span is indexed and notifies people even though the panel shows it as code. Typed text also has effects: writing `@everyone` or `/hello` by hand triggers a mention or a command. One generic token grammar fixes the duplication and gives every new reference kind a single place to plug in. With that grammar, only references picked from a popover take effect.

## What Changes

- Introduce one inline token grammar `<kind:id>` for stored message bodies. It has one shared tokenizer in `@abinest/contracts` that skips code spans and code blocks. The API, the renderer and the editor all use it.
- **BREAKING** A user mention is stored as `<mention:<userId>>` instead of `@<user:<userId>>`.
- **BREAKING** The everyone mention is stored as `<mention:everyone>`. A literal `@everyone` in a body is plain text and is no longer indexed or notified.
- **BREAKING** A plugin command is invoked only by a body that starts with `<command:<name>>`. The member picks it from a new `/` popover at the start of the composer. A typed `/hello` is plain text and dispatches nothing.
- A body that starts with a command token naming no registered command, or that starts with a command token in a room kind that does not dispatch commands, is rejected with `422` and a new `COMMAND_INVALID` code.
- A command token anywhere else in a body renders as a reference chip. It does not dispatch and is not validated.
- Text that a member types and that looks like a token never takes effect. The editor already stores typed `<` as `&lt;`, and the tokenizer does not match it.
- New endpoint `GET /api/v1/rooms/:id/command/search` lists registered commands for the `/` popover.
- `PluginCommand` in `@abinest/plugin-sdk-server` gains an optional `description` shown in the popover.
- The plugin command event is emitted only for a create whose body starts with a command token. This replaces the current emit on every create.
- No data backfill. Existing development bodies that hold `@<user:id>` or `@everyone` render as plain text afterwards. The `MessageMention` table and its rows are not changed.

## Capabilities

### New Capabilities
- `message-inline-tokens`: the `<kind:id>` grammar, code-aware tokenizing, escaping of typed text, and rendering of known and unknown kinds.
- `message-commands`: invoking a plugin command through a leading `<command:name>` token, validating it, dispatching it after commit, and listing command candidates for a room.

### Modified Capabilities
- `message-mentions`: mention token shape becomes `<mention:userId>` and `<mention:everyone>`, and literal `@everyone` stops being a mention.
- `message-composer`: mention serialization changes, and a `/` command popover is added at the start of the compact composer in `CHAT` and `GROUP` rooms.
- `room-messages`: the slash-command dispatch requirements move to `message-commands`. The private-room `@everyone` scenario uses the new token.
- `plugins`: command registration accepts an optional `description`, and the hello scenarios invoke `hello` through the command token.

## Impact

- **Code:**
  - `packages/contracts`: the mention schema helpers are replaced by an inline token module, and `COMMAND_INVALID` is added to `ErrorCode`. `markdown-it` becomes a contracts dependency.
  - `apps/api`: the messages service, `message-mentions.ts`, the plugin command listener and `plugin-slash-command.ts` (removed) change, a command search endpoint and a Bruno request are added, and the worker registration protocol carries `description`.
  - `apps/panel`: the renderer, the TipTap mention extension, a new command suggestion extension, `RichMessageField.vue`, and the message preview helper change.
- **Database:** no schema, migration or data change. `MessageMention` keeps its shape. Stored bodies are not rewritten.
- **Packages:** `@abinest/contracts` and `@abinest/plugin-sdk-server` change and need a changeset.
- **Plugins:** plugin bodies sent through `messages.send` that mention users must use `<mention:id>`. Handlers keep receiving `{ name, args, roomId, messageId, userId }`.
- **Docs (`abinest/docs`):** the pages that describe slash commands and mentions change. They are listed in tasks.
