# Proposal

## Why

Sohbet, özel ve grup akışında bir mesaja bağlanmanın yolu yok. `parentId` yalnız duyuru thread’inde geçerli; düz odada gönderilirse `409 ROOM_KIND_INVALID`. Kullanıcı ya mention’a ya da gövde içinde alıntı metnine kalıyor; hedef mesaja zıplanamıyor.

## What Changes

- Prisma şeması değişmez. `Message.parentId` (nullable FK, `onDelete: Cascade`, mevcut index) sohbet / özel / grup satırında da dolu olabilir. Yeni kolon, index, enum, cascade veya migration yoktur. Backfill yoktur. Delta spec bu “şema durur, sohbet `parentId` değeri artık yasak değil” veri kuralını saymalıdır.
- `CHAT` / `PRIVATE` / `GROUP` create isteğe bağlı `parentId` kabul eder. Parent aynı odadaki herhangi bir mesaj olabilir (alıntılı mesaj dahil). Başka oda, bilinmeyen id → `404 MESSAGE_NOT_FOUND`. `title` hâlâ yok. Parent’ın `lastActivityAt` / `sequence` değerine dokunulmaz. Duyuru odası, `GET /messages/:id/replies` ve cevaba-cevap yasağı aynı kalır.
- **BREAKING (API şekli):** list, get, create, patch cevapları ve `message.created` / `message.updated` gövdesindeki `messageSchema` `replyTo` taşır. Chat quote’ta `{ id, author, bodyPreview }`; `parentId` boşsa veya duyuru mesajındaysa `null`. `bodyPreview` parent gövdesinin ilk satırı, en fazla 80 karakter (kesilince `…`). Author mevcut public user (`id`, `email`, `name`, `avatarUpdatedAt`). `replyTo` okuma anında join’dir; snapshot kolonu yoktur.
- Alıntı yeni bildirim tipi üretmez ve mention token’ı otomatik eklemez. Unread mevcut create yoludur; ping isteyen gövdeye mention koyar.
- Panel: onaylı sohbet satırında hover Reply (arşiv ve outbox satırında yok). Composer’da düzenleme şeridine benzer alıntı şeridi; alan + gönder aynı satırda kalır. Reply ve edit aynı anda durmaz. Satırda tek katman quote (yazar + preview); tıklayınca mevcut permalink. İç içe quote yığını yok. Alıntılı satır her zaman lead. Outbox `chat` taslağı `parentId` taşır.

`design.md` create → parent join → `replyTo` ve panel Reply / şerit / `message.updated` ile quote güncellemesini diyagramla göstermelidir.

## Capabilities

### New Capabilities

- (yok)

### Modified Capabilities

- `room-messages`: Sohbet `parentId` yasağı kalkar; `replyTo`; quote create kuralları; liste hâlâ odadaki her mesajı döner.
- `realtime-room-events`: Chat quote `threadId` null; `message.updated` cache’deki `replyTo` özetlerini günceller.
- `message-composer`: Alıntı şeridi; Reply mention basmaz; edit XOR reply.
- `panel-directory-shell`: Hover Reply, satırda tek katman quote, permalink, lead kuralı.
- `message-outbox`: Chat taslağı `parentId` / quote preview; live eşleşme `parentId` ile.

## Impact

- `@abinest/contracts`: `createChatMessageSchema.parentId` isteğe bağlı; `messageSchema.replyTo`; PATCH şeması `parentId` almamaya devam eder (`updateChatMessageSchema` create ile alias kalmamalı).
- `apps/api`: `MessagesService.createChat` parent doğrular ve persist eder; `toMessage` parent’ı join eder; Bruno create örneği. Prisma / migration yok.
- `apps/panel`: `MessageStream` hover + şerit + quote satırı, outbox, `matchesInFlight`, `applyMessageUpdated` çocuk `replyTo` yaması, i18n.
- Duyuru thread’i, mention inbox, bildirim tipleri, mesaj silme ve dizin rozeti bu turun dışında.
