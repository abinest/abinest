# @abinest/plugin-sdk-server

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

- 15963c0: Plugins can put interactive cards inside members' messages. A plugin that uses the new APIs declares `engines.sdk` `^0.2.0`.

  - `app.embeds.create({ roomId, kind, ref })` registers a card for a room and returns the host embed id; `app.embeds.publish(kind, ref, data)` pushes live data (a JSON object up to 4096 bytes) to everyone viewing the room.
  - Routes can set `scope: "room" | "embed"` and `roomKinds`. The host checks room access itself and passes `req.room` and `req.embed` to the handler.
  - `PluginHttpError(status, code, message?)` and `isPluginHttpError` let a route reject with `400`, `403`, `404`, `409` or `422` and a plugin error code. The host answers with `PLUGIN_REJECTED` and `pluginCode`.
  - `escapeMessageText(text)` escapes plain text so it cannot become a mention, command or card in a message body.
  - New types: `PluginRouteScope`, `PluginReqRoom`, `PluginReqEmbed`, `PluginHttpErrorStatus`.

### Patch Changes

- Updated dependencies [38b37db]
- Updated dependencies [525aaec]
- Updated dependencies [d085888]
  - @abinest/contracts@0.2.0-next.0

## 0.1.0

### Minor Changes

- 96bada9: Initial release of abinest. The shared packages (`@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/cli`, `@abinest/eslint-config`, `@abinest/tsconfig`) are published to GitHub Packages, and the `api` and `panel` images to GHCR.
- ce90eb8: **Breaking:** `plugin.json` now requires `engines.core` and `engines.sdk`, each a valid semver range. A manifest without them is rejected: the host skips the plugin and `abinest build`, `watch` and `pack` fail. The ranges are only validated for now and are not compared with any version.

  `pluginManifestSchema`, `PluginManifest`, `PLUGIN_ID_PATTERN`, `PLUGIN_VERSION_PATTERN`, `PLUGIN_ENTRY`, `PLUGIN_UI_ENTRY` and `PLUGIN_UI_STYLE` moved from `@abinest/plugin-sdk-server` to `@abinest/contracts`, and the SDK no longer exports them. Import them from `@abinest/contracts`.

- 96bada9: Add runtime panel plugin UI: new `@abinest/plugin-sdk-panel` package, `ui` manifest flag, `abinest build`/`watch` panel entry (`dist/ui.js`, Vue SFC support), and the `plugins/ui` listing contract.

### Patch Changes

- 2e1441f: Move package tests out of `src/` into a mirrored `test/` directory. Builds now use `tsconfig.build.json` and emit only runtime output to `dist/`, so `files` no longer needs spec exclusions. Published tarball contents are unchanged.
- Updated dependencies [2be5762]
- Updated dependencies [96bada9]
- Updated dependencies [2e1441f]
- Updated dependencies [ce90eb8]
- Updated dependencies [96bada9]
  - @abinest/contracts@0.1.0
