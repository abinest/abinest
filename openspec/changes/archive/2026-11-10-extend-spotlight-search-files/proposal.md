# Proposal

## Why

Spotlight finds people, rooms, and messages, but a file is only reachable by opening the message it was attached to. Users need the same dialog to match an attachment by its file name and open that message.

## What Changes

- **BREAKING**: Extend `GET /search` with a fourth `files` group and independent `filesLimit` / `filesCursor` pagination. A trimmed query shorter than 3 characters still returns every group empty without running fuzzy search.
- The files group matches `File.originalName` with the existing trigram similarity. A hit exists only when that file has a `MessageAttachment` on a message in a room the caller can currently read, using the same visibility rules as message search (including readable archived workspace rooms and readable hidden private/group rooms). Unattached uploads stay out of search. Search stays read-only.
- Each file item includes the file id, `originalName`, the owning message id, and room context (`id`, `name`, `kind`) so the client can open `/rooms/:roomId/messages/:messageId`. A reply attachment uses that reply's id. The item also includes a `preview` string: the announcement root title when the message is an announcement root or an announcement reply (the reply has no title of its own; the preview is the parent root title), and otherwise the existing message body preview (first line, 80 characters, ellipsis). An empty preview stays an empty string.
- Spotlight renders People, Rooms, Messages, then Files. A file row's title is `originalName`. Its second line is the room name, and when `preview` is non-empty, that preview after a separator. Selecting a file closes the dialog and opens the owning message permalink. File rows do not show a presence indicator.
- Add a GIN trigram index on `File.originalName`. No model fields, enums, relations, uniqueness constraints, nullability, defaults, cascades, stored search columns, or data backfills. `pg_trgm` is already enabled; this migration MUST NOT repeat the extension exception.
- The delta specs MUST enumerate the `File.originalName` index. `design.md` is required and MUST diagram the four-group search, the attachment-to-readable-room filter, and how `preview` is chosen.

`extend-spotlight-search-rooms` is implemented and not yet archived. The main `global-search` and `panel-directory-shell` specs on disk still describe the earlier two-group dialog. This change's deltas restate the three-group contract those artifacts and the code already use, then add files. Archive the rooms change before this one so a later sync cannot replace the four-group text with the three-group text.

## Capabilities

### New Capabilities

- None

### Modified Capabilities

- `global-search`: Four-group search response, file results and pagination, file-name trigram index, and the `preview` rule for announcement titles versus body text.
- `panel-directory-shell`: Spotlight group order ending in Files, file row title and second line, and selecting a file opens the owning message permalink.

## Impact

- `@abinest/contracts`: `filesLimit` / `filesCursor`, `files` page, file hit `{ id, originalName, messageId, room, preview }`.
- `apps/api`: files trigram query joined through `message_attachments` and `messages` with the message-search room predicates, parent-title lookup for announcement replies, files cursors, tests, Bruno.
- `apps/api/prisma/schema.prisma` and one create-only migration: GIN trigram index on `File.originalName` only.
- `apps/panel`: Spotlight People / Rooms / Messages / Files, file rows, TR/EN group label. Uploader-only `GET /files` routes stay unchanged; this does not add a file list.
