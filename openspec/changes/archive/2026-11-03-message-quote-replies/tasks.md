# Tasks

## 1. Contracts

- [x] 1.1 `messageSchema` içine `replyTo` ekle: `null` veya `{ id, author: messageAuthorSchema, bodyPreview: string }`. `createChatMessageSchema` isteğe bağlı `parentId` (`string` min 1) alsın. `updateChatMessageSchema` create ile alias olmasın; yalnız `body` 1–4000. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 Contracts test / mevcut `messages.service.spec` şema iddialarını güncelle: chat body `parentId` kabul, `title` hâlâ red; PATCH şeması `parentId` red. `createChatMessageSchema.safeParse({ body: "merhaba", parentId: "x" }).success` true olduğunu doğrula.

## 2. API: mapper, create, list/get

- [x] 2.1 `messageWithAuthor` parent + parent.author include etsin. `toMessage(row, roomKind)` duyuru veya boş `parentId` için `replyTo: null`; sohbet/özel/grup quote için `bodyPreview` (ilk satır, trim, 80, `…`). Prisma şemasına kolon/migration ekleme. Mapper birim testi veya service spec ile uzun satır kesmesini ve duyuru cevabında `replyTo` null olduğunu doğrula.
- [x] 2.2 `createChat`: aynı odada herhangi bir mesaj `parentId` (alıntılı dahil) kabul; yok/başka oda `404 MESSAGE_NOT_FOUND`; persist `parentId`; parent `lastActivityAt` dokunma; `emitAfterCommit(..., null, null)`. Eski `409 ROOM_KIND_INVALID` chat parent yolunu kaldır. Service spec ile quote, nested quote, kendi mesajı, unknown parent, başka oda, arşiv ve `threadId` null senaryolarını doğrula.
- [x] 2.3 List/get/create/update cevapları `replyTo` taşısın. Chat listesi `parentId` dolu satırları içermeye devam etsin (filtre ekleme). Duyuru replies hâlâ `409` sohbette. `bruno/messages/create.bru` quote örneği (body + parentId) ekle veya mevcut create’i kırmadan ikinci istek yaz. `pnpm --filter @abinest/api test -- messages.service.spec.ts` geçsin.

## 3. Panel: outbox ve cache

- [x] 3.1 Outbox `chat` taslağı `parentId` + quote preview (yazar etiketi, `bodyPreview`) taşısın; `createChat` onları göndersin; failed localStorage reload aynı parent’ı korusun. `matchesInFlight` chat eşleşmesinde `parentId` (yoksa null) karşılaştırsın. `writeConfirmed` anahtarı outbox `kind === "reply"` ise replies, değilse `rooms.messages` — `message.parentId` kullanmasın. Quote send’in stream cache’e düştüğünü ve `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 3.2 `applyMessageUpdated` id replace sonrası aynı oda cache’lerinde `parentId === updated.id` olan satırların `replyTo.bodyPreview` / author’ını güncellesin; quoting satırı ikinci kez prepend etmesin. Parent edit event’inde quote preview’ın değiştiğini doğrula.

## 4. Panel: composer ve satır

- [x] 4.1 `MessageQuoteBanner` (edit şeridiyle aynı yerleşim: vurgu, yazar + ilk satır, kapat). `MessageStream` quote kipi: Reply mention basmaz, taslağı ezmez, vazgeç istek atmaz, send `parentId` ile outbox’a girer, edit XOR quote (edit’ten çıkınca taslak geri). i18n `en`/`tr` (yanıtla, yanıtlama şeridi, vazgeç). Composer tek satır + üst şerit ve locale anahtarlarının durduğunu doğrula.
- [x] 4.2 Onaylı sohbet satırında hover Reply (`aria-label`), kalemin solunda; kendi ve yabancı satırda var; outbox/in-flight ve arşivde yok. Alıntılı satır quote bar (tek katman) + her zaman lead; bara tıklayınca `/rooms/:roomId/messages/:parentId`. Outgoing quote satırı da bar göstersin. Thread kartına quote bar ekleme. Hover/bar/permalink’in stream’de göründüğünü doğrula.

## 5. Doğrulama

- [x] 5.1 `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test -- messages.service.spec.ts`, `pnpm --filter @abinest/panel typecheck` ve ilgili lint’in geçtiğini doğrula. Yeni Prisma migration dosyası olmadığını doğrula.
- [ ] 5.2 Elle: sohbet mesajına Reply, şerit, send, akışta tek katman quote ve permalink; alıntılanmış mesaja ikinci Reply (ekranda yalnız tıklanan parent); kendi mesajına Reply; parent düzenlenince açık odada quote preview güncellenir; mention yoksa yeni bildirim tipi yok; arşivde Reply yok; duyuru odası eski thread cevap; failed quote reload sonrası aynı parent ile retry.
