# @abinest/panel

## 0.2.0-next.0

### Minor Changes

- 38b37db: **Breaking:** message references use one inline token grammar, `<kind:id>`, and a plugin command runs only from a leading command token.

  - A user mention is stored as `<mention:userId>` and the everyone mention as `<mention:everyone>`. The old `@<user:id>` form and a literal `@everyone` are plain text now. Existing message bodies are not rewritten.
  - A plugin command runs only when the body starts with `<command:name>`, inserted from the new `/` popover at the start of the composer in `CHAT` and `GROUP` rooms. Typed `/name` is plain text. A leading command token that no running plugin registers, or one in another room kind, is rejected with `422` and `COMMAND_INVALID`. A command token elsewhere in a body renders as a chip and does nothing.
  - Tokens inside inline code and code blocks are ignored by the mention index, command dispatch and the renderer. Typed token-like text is stored escaped, so it never becomes a token.
  - New `GET /api/v1/rooms/:id/command/search` lists the registered commands for a room.
  - `@abinest/plugin-sdk-server`: `PluginCommand` has an optional `description` shown in the popover. Plugins that send mentions through `messages.send` must use `<mention:id>`.
  - `@abinest/contracts` adds `inlineTokens`, `extractInlineTokens`, `parseLeadingCommand`, `serializeInlineToken`, `INLINE_TOKEN_KINDS`, `EVERYONE_MENTION_ID`, `commandCandidatesQuerySchema`, `commandCandidatesSchema` and the `COMMAND_INVALID` error code. It removes `serializeUserMention`, `findMentionMatches` and `EVERYONE_MENTION_TOKEN`, and now depends on `markdown-it`.
  - Quoted-message rows, edit and quote banners and search results show a plain-text preview (markdown marks dropped, mentions as `@name`, commands as `/name`) instead of the raw first line. `@abinest/contracts` adds `messagePreview`.

### Patch Changes

- Updated dependencies [38b37db]
- Updated dependencies [13b4bbb]
- Updated dependencies [525aaec]
- Updated dependencies [d085888]
  - @abinest/contracts@0.2.0-next.0
  - @abinest/plugin-sdk-panel@0.2.0-next.0

## 0.1.0

### Minor Changes

- 96bada9: Initial release of abinest. The shared packages (`@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/cli`, `@abinest/eslint-config`, `@abinest/tsconfig`) are published to GitHub Packages, and the `api` and `panel` images to GHCR.

### Patch Changes

- Updated dependencies [2be5762]
- Updated dependencies [96bada9]
- Updated dependencies [2e1441f]
- Updated dependencies [ce90eb8]
- Updated dependencies [96bada9]
  - @abinest/contracts@0.1.0
  - @abinest/plugin-sdk-panel@0.1.0
