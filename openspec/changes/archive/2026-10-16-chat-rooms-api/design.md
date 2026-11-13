# Design

## Context

`Project` ve `Membership` duruyor; üyelik admini projeyi günceller, üye okur. Liste sözleşmesi `createCursorQuerySchema` + `buildCursorPage` (`limit + 1`, imleç `id`). Slug `slugifyProjectName` + `claimSlug` (P2002 retry). URI sürümü `/api/v1`. Global JWT guard oturumsuz isteği `401` yapar. `UsersController` `@Roles("ADMIN")` — DM hedefi için insan araması yoktur. Panel bu değişiklikte yok. Bkz. proposal.md, `specs/workspace-rooms/spec.md`, `specs/room-messages/spec.md`.

## Goals / Non-Goals

**Goals:**

- Tek mesaj tablosu, dört `Room.kind`, `RoomParticipant` yalnız `PRIVATE` / `GROUP`.
- Dizin tek HTTP okuması olsun; panel sonra N+1 yapmasın.
- Workspace / oda slug'ı proje ile aynı transliterasyon ve çarpışma kuralını kullansın.

**Non-Goals:**

- Panel, WebSocket, mesaj düzenleme/silme, ek, arama, okunmamış sayısı hesabı.
- `directKey` veya 1-1 için unique index.
- Proje oluşturunca varsayılan workspace.
- İnsan arama ucu.

## Decisions

### Şema

`Workspace` (`projectId`, `name`, `slug`, `@@unique([projectId, slug])`). `Room` (`workspaceId?`, `name`, `slug`, `kind`, `@@unique([workspaceId, slug])`). `RoomParticipant` (`roomId`, `userId`, `role` `OWNER|MEMBER`, `lastReadAt?`, `hiddenAt?`). `Message` (`roomId`, `authorId`, `parentId?`, `title?`, `body`). `directKey` yok.

Postgres'te `(NULL, slug)` unique'i tekrarlara izin verir. `PRIVATE` / `GROUP` slug çarpışması serviste, `workspaceId: null` odaları arasında `claimSlug` ile çözülür. `PRIVATE` adı saklanan `"private"` string'idir; dizin diğer katılımcıyı basar.

Kind kuralları Prisma CHECK değil, servis. Alternatif: ayrı `Announcement` / `PrivateChat` tabloları. Reddedildi; tek `Message` ve tek oda listesi.

### Modüller

`apps/api/src/workspaces/`, `rooms/`, `messages/`. Her biri Prisma ile üyelik ve katılımcı okur; `ProjectsModule` export etmez. `AppModule` üçünü import eder.

Uçlar:

| Method | Path | Kim |
| --- | --- | --- |
| GET | `/directory` | oturum |
| POST | `/projects/:slug/workspaces` | proje ADMIN |
| PATCH/DELETE | `/projects/:slug/workspaces/:workspaceSlug` | proje ADMIN |
| POST | `/projects/:slug/workspaces/:workspaceSlug/rooms` | proje ADMIN |
| PATCH/DELETE | `/projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug` | proje ADMIN |
| POST | `/rooms/private` | oturum |
| POST | `/rooms/group` | oturum |
| GET | `/rooms/:id` | gören |
| POST/DELETE | `/rooms/:id/participants` | grup OWNER / kendi leave |
| PATCH | `/rooms/:id/read` | PRIVATE/GROUP katılımcı |
| PATCH | `/rooms/:id/hidden` | PRIVATE/GROUP katılımcı |
| GET/POST | `/rooms/:id/messages` | gören / yazabilen |
| GET | `/messages/:id/replies` | duyuru kökü |

Workspace oda yazmaları `WorkspacesController` altında kalır; id ile okuma `RoomsController`. Alternatif: her oda yalnız `/rooms`. Nested slug, mevcut `/projects/:slug` ile aynı URL dilini verir.

### Görünürlük

`ANNOUNCEMENT` / `CHAT`: `Room → Workspace → Membership(userId, projectId)`. Yoksa `ROOM_NOT_FOUND` (proje listesindeki gibi varlık sızdırılmaz). Workspace CRUD'da proje yok/üye değilse `PROJECT_NOT_FOUND`; workspace yoksa `WORKSPACE_NOT_FOUND`.

`PRIVATE` / `GROUP`: `RoomParticipant` satırı. Yoksa `ROOM_NOT_FOUND`.

Yazma: proje odasında üyelik yeter (`MEMBER` mesaj yazar, yalnız `ADMIN` oda açar). Özel/grupta katılımcı yeter.

### 1-1 find-or-create

Bir transaction: çağıranın `PRIVATE` katılımları içinde hedef `userId`'nin de olduğu odayı ara (`participants.every` tam 2). Varsa onu dön. Yoksa `Room` + iki `RoomParticipant` (`MEMBER`). Unique index yok; eşzamanlı iki insert iki oda üretebilir. Kabul.

Alternatif `directKey`. Kullanıcı reddetti.

### Slug yardımcısı

`slugifyProjectName` fallback `project` sabitler. `apps/api/src/common/slug.ts` içine `slugifyName(name, fallback)` taşınır; proje `project`, workspace `workspace`, oda `room` fallback kullanır. `new` reserved aynı kalır. Workspace `claimSlug` `projectId` ile sınırlıdır; workspace odası `workspaceId` ile; `PRIVATE`/`GROUP` `workspaceId: null` kümesi ile.

### Sözleşme

`@abinest/contracts` altında `workspaces/`, `rooms/`, `messages/`. Mesaj yazarı `{ id, email, name }` — `publicUserSchema`'dan `role` düşer. Dizin öğesi proje + nested workspace + nested room; ayrı kök diziler `privateRooms` ve `groupRooms`. Tarihler ISO string. Sayfa `buildCursorPage`, mesaj imleci `id`.

Yeni kodlar: `WORKSPACE_NOT_FOUND` 404, `ROOM_NOT_FOUND` 404, `MESSAGE_NOT_FOUND` 404, `ROOM_KIND_INVALID` 409, `ROOM_INSUFFICIENT_ROLE` 403, `ROOM_LAST_OWNER` 409, `ROOM_PARTICIPANT_EXISTS` 409.

### Dizin sorgusu

İki Prisma okuması: (1) çağıranın `memberships` include `project.workspaces.rooms` (kind in ANNOUNCEMENT, CHAT), sıra proje adı / workspace adı / oda adı. (2) çağıranın `roomParticipants` include `room.participants.user` where kind in PRIVATE, GROUP. Mapper birleştirir. `hiddenAt` dolu oda da döner.

## Risks / Trade-offs

- [Eşzamanlı 1-1 iki oda açabilir] → Spec mevcut odayı yeniden kullanır; unique yok. Panel sonra ilk odayı seçerse birleşmez; bilinçli borç.
- [`@@unique([workspaceId, slug])` NULL tekrarları] → Servis `claimSlug` null kümesinde.
- [Üye listesi ADMIN-only] → `POST /rooms/private` `userId` ister. Panel değişikliği insan araması ekler.
- [Mesaj silme yok] → Workspace/oda silmek cascade ile gider; tek mesaj kalır.

## Migration Plan

`pnpm --filter @abinest/api db:create-migration -- --name chat-rooms`. Apply yok. Geri alma: migration klasörünü ve kodu revert. Mevcut `projects` satırları workspace almaz.
