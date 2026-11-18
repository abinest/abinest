# Proposal

## Why

The chat, private room, group and thread body is a plain textarea. Bold, code, lists and links cannot be written; the stored body is also plain text on screen. Mention and image will come later; the field they will sit in should be rich text now, while the body stays in today's string contract.

## What Changes

- The `CHAT`, `PRIVATE`, `GROUP` composer and the thread reply composer become a rich text field that stays on a single row. The send control sits on the same row as the field, vertically aligned. Enter sends, Shift+Enter breaks the line. A permanent format bar does not open a second row.
- The thread title stays a plain single-line field. The thread body uses the same rich field; a small format bar may sit above it. In this body Enter breaks the line, and send is a separate control.
- The sent `body` stays a markdown string. The existing length rules apply to this string: chat and reply 1–4000, thread body at most 4000 and not sent if empty. The title stays plain text of 1–120.
- The stream, thread root and replies print the body with a separate renderer. An editor is not opened for every message. Allowed set: bold, italic, inline code, code block, link, bullet list, numbered list, line break. Heading, table, quote, image and raw HTML are not written and not printed as structure.
- Stored plain text is read as is. Markdown outside the set stays as text. A link opens only `http`, `https` and `mailto`. The renderer does not run HTML in the body.
- Mention, mention notifications, image or file upload, message editing and deletion, and collaborative editing are outside this change.

## Capabilities

### New Capabilities

- `message-composer`: Writing limited markdown in the chat and thread body, sending the same string, and printing it sanitized in the stream.

### Modified Capabilities

- None. `room-messages` continues to hold the body as a trimmed string; the server does not interpret markdown. `realtime-room-events` carries the same message body. `panel-feedback` stays on the short confirmation on send success.

## Impact

- `apps/panel`: `MessageComposer`, `ThreadComposer`, `MessageStream`, `ThreadCard`. `en` / `tr` texts. A new editor dependency. The plain `NText` body printing in the stream is removed.
- API, Prisma and `@abinest/contracts` do not change. There is no new table, column or migration.
- `design.md` must contain the diagram of this flow: two composer densities, one field, markdown string, separate renderer.
- The in-progress `panel-directory-shell` writes the composer as a plain textarea and the body as plain text. This change replaces that screen behavior; that change's spec file is not edited here.
