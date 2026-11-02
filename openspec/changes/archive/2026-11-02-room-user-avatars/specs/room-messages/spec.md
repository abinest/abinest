# Spec Delta

## ADDED Requirements

### Requirement: Room faces show the author's avatar photo
When a room message row or thread card shows an author face, the panel MUST use a same-origin `<img>` / avatar `src` pointing at that author's avatar bytes for size `thumb` when `avatarUpdatedAt` is set. The browser MUST authenticate the image request with the session cookie. The panel MUST NOT fetch avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The URL MUST include a cache-busting query derived from `avatarUpdatedAt`. When `avatarUpdatedAt` is null, or when the image fails to load, the face MUST fall back to initials from name or email. Consecutive messages from the same author MUST keep the empty alignment column and MUST NOT repeat the face. Directory private-room rows and the private-room header MUST stay name text in this change.

#### Scenario: Photo on a chat lead row
- **WHEN** a signed-in user views a chat message whose author has a non-null `avatarUpdatedAt`
- **THEN** the lead-row face loads that author's `thumb` avatar from the cookie-authenticated URL and does not fetch bytes through the JSON client

#### Scenario: Initials when no avatar
- **WHEN** a signed-in user views a chat message whose author has a null `avatarUpdatedAt`
- **THEN** the face shows initials and does not request avatar bytes

#### Scenario: Image error falls back
- **WHEN** the author's avatar image request fails
- **THEN** the face shows initials

#### Scenario: Thread reply face
- **WHEN** a signed-in user views an announcement reply whose author has an avatar
- **THEN** the reply face loads that author's `thumb` avatar from the cookie-authenticated URL

#### Scenario: Grouped follow-up has no face
- **WHEN** two consecutive visible chat rows have the same author
- **THEN** only the lead row shows a face and the follow-up keeps the empty alignment column

## MODIFIED Requirements

### Requirement: Authorized caller lists messages in a room
A signed-in caller who can see a room MUST be able to list its messages as a cursor page (`data`, `nextCursor`, `hasMore`). For kind `ANNOUNCEMENT` the page MUST include only messages whose `parentId` is empty (roots), and the default order when no sort is given MUST be `lastActivityAt` descending. For kind `CHAT`, `PRIVATE`, and `GROUP` the page MUST include every message in that room, the default order when no sort is given MUST be `createdAt` descending, and those kinds MUST NOT persist a non-empty `parentId`. Each item MUST include id, room id, `parentId`, `title`, `body`, room-local `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, and the author's public user (`id`, `email`, `name`, `avatarUpdatedAt`). `avatarUpdatedAt` MUST be an ISO datetime string when that author has an avatar, or null when they do not. The author object MUST NOT include avatar URLs or storage keys. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Chat page is a flat stream
- **WHEN** a project member lists messages in a `CHAT` room that has three messages
- **THEN** the page contains those three messages, newest `createdAt` first, each with a distinct increasing room sequence, empty `parentId`, and empty `title`

#### Scenario: Announcement page is roots only
- **WHEN** a project member lists an `ANNOUNCEMENT` room whose older root received the latest reply
- **THEN** the page contains only roots and places that older root first by its newer `lastActivityAt`

#### Scenario: Private room hides from non-participants
- **WHEN** a signed-in user who is not a participant lists messages in a `PRIVATE` room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

#### Scenario: Author stamp when avatar exists
- **WHEN** a project member lists a message whose author has an avatar
- **THEN** that author's `avatarUpdatedAt` is a non-null datetime and the object omits avatar URLs

#### Scenario: Author stamp when no avatar
- **WHEN** a project member lists a message whose author has no avatar
- **THEN** that author's `avatarUpdatedAt` is null
