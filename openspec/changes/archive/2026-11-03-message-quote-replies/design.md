# Design

## Context

See proposal.md — Why. `MessagesService.createChat` `parentId` görünce `409 ROOM_KIND_INVALID` atar ve satırı `parentId: null` yazar. `createAnnouncement` parent’ı `parentId: null` kök ile sınırlar, `threadId` basar, kök `lastActivityAt` günceller. Chat listesi `parentId` filtrelemez (yalnız duyuru kökleri `parentId: null`). `toMessage` `replyTo` taşımaz. `messageWithAuthor` parent join etmez.

Panel `MessageStream` hover kalem + `MessageEditBanner` düzenleme kipi. Outbox `chat` yalnız `{ body }` gönderir. `matchesInFlight` chat için `event.message.parentId === null` ister. `writeConfirmed` `message.parentId` doluysa `queryKeys.messages.replies` yazar — chat quote bu yola düşerse sohbet akışına eklenmez.

Prisma `Message.parentId` zaten var (`onDelete: Cascade`, index). Migration yok.

## Goals / Non-Goals

**Goals:**

- Chat / private / group create’te isteğe bağlı `parentId` + okumada canlı `replyTo`.
- Panel hover Reply, composer quote şeridi (edit XOR), satırda tek katman quote, outbox `parentId`.
- `message.created` chat quote’ta `threadId` null; `message.updated` çocuk `replyTo` yaması.

**Non-Goals:**

- Yeni kolon / migration / silme / `SetNull`.
- Duyuru thread modeli, `GET /messages/:id/replies` sohbete açmak, iç içe quote UI.
- `message.replied` bildirimi, Reply’de otomatik mention.
- Thread kartında quote bar.

## Decisions

### parentId reuse, ayrı replyToId yok

Chat quote ve duyuru cevabı aynı kolonu paylaşır; anlamı `room.kind` ayırır. Chat listesi zaten her satırı döner; `threadId` chat quote’ta null kalır, kök `lastActivityAt` oynamaz.

Alternatif: `replyToId` + `onDelete: SetNull`. Silme bu turda yok; ekstra kolon ve migration reddedildi. Cascade silme gelince quote’lar parent ile gider — risk aşağıda.

### replyTo okuma join, snapshot kolonu yok

`messageWithAuthor` `parent: { include: { author } }` ekler. `toMessage(row, roomKind)` duyuruda `replyTo: null`; sohbet/özel/grupta `parentId` doluysa `{ id, author, bodyPreview }`. `bodyPreview`: parent `body` ilk satır, trim, max 80, kesilince `…`. Parent yoksa (FK ihlali beklenmez) `replyTo` null.

PATCH parent gövdesini değiştirir; quoting satırın DB’si değişmez. Canlı join bir sonraki HTTP okumada yeni preview verir. Açık oda için panel `applyMessageUpdated` içinde `parentId === updated.id` olan cache satırlarının `replyTo.bodyPreview` / author’ını yerinde yazar.

### createChat parent doğrulama

`findFirst({ id: parentId, roomId: room.id })` — `parentId: null` filtresi yok (alıntılı mesaja alıntı serbest). Yoksa `404 MESSAGE_NOT_FOUND`. `title` hâlâ yasak. Persist `parentId: parent.id`. `emitAfterCommit(room, message, null, null)`.

`createChatMessageSchema` isteğe bağlı `parentId`. `updateChatMessageSchema` body-only kalır; create ile alias kalkar (`updateMessageSchema` zaten `parentId` almaz).

### Outbox ve cache

`OutboxDraft` / `OutboxItem` chat için `parentId: string | null` ve failed persist için quote preview (yazar etiketi + `bodyPreview`). `createChat({ body, parentId? })`.

`matchesInFlight` chat: `threadId === null` ve `parentId` (yoksa null) event ile eşit.

`writeConfirmed` **kind** ile dallanır: `reply` → `messages.replies(threadId)`; `chat` / `thread` → `rooms.messages`. `message.parentId` anahtar seçmez.

```mermaid
sequenceDiagram
  participant Panel
  participant Outbox
  participant API as MessagesService
  participant DB
  participant RT as RealtimePublisher

  Panel->>Outbox: enqueue chat plus parentId
  Outbox->>API: POST /rooms/:id/messages
  API->>DB: load parent in same room
  alt parent missing or other room
    API-->>Outbox: 404 MESSAGE_NOT_FOUND
  else archived
    API-->>Outbox: 409 ROOM_ARCHIVED
  else ok
    API->>DB: tx sequence plus message parentId plus mentions
    API->>RT: message.created threadId null
    API-->>Outbox: message with replyTo
    Outbox->>Panel: prepend rooms.messages not replies
  end
```

### Panel quote kipi

Hover Lucide Reply, kalemin solunda; her onaylı satır (kendi dahil), arşiv / outbox yok. `MessageQuoteBanner` edit şeridiyle aynı yerleşim (vurgu + ilk satır + kapat). Composer state: Compose | Quote | Edit; Quote↔Edit birbirini iptal eder (edit’ten çıkınca taslak geri). Reply mention basmaz.

Alıntılı satır `lead: true`. Quote bara tıklayınca mevcut permalink. Preview tek katman: `replyTo`, parent’ın parent’ı çizilmez.

```mermaid
stateDiagram-v2
  [*] --> Compose: room open
  Compose --> Quote: reply on confirmed row
  Quote --> Compose: cancel or successful send
  Compose --> Edit: pencil on own confirmed row
  Edit --> Compose: cancel or successful save
  Quote --> Edit: pencil
  Edit --> Quote: reply
  Quote --> Compose: leave room
  Edit --> Compose: leave room
```

```mermaid
flowchart TD
  Created["message.created chat"] --> Thread{threadId set?}
  Thread -->|yes announcement reply| Replies["prepend messages.replies"]
  Thread -->|no| Stream["prepend rooms.messages"]
  Updated["message.updated"] --> Replace["replace row by id"]
  Replace --> Kids["patch replyTo on cached rows whose parentId is that id"]
```

## Risks / Trade-offs

- [writeConfirmed parentId ile replies cache] → quote akışta görünmez. Mitigation: anahtar outbox `kind`, `parentId` değil.
- [matchesInFlight parentId === null] → canlı event quote’u eşlemez, çift satır. Mitigation: chat eşleşmesi `parentId` karşılaştırır.
- [onDelete Cascade] → ileride mesaj silme quote’ları da siler. Mitigation: silme bu turda yok; silme gelince `SetNull` veya ayrı kolon.
- [replyTo stale until updated walk] → parent edit event’i kaçarsa reconnect HTTP listesi canlı join ile düzeltir.
- [İki semantik bir kolon] → duyuru listesi hâlâ `parentId: null` kökler. Chat `threadId` null. Mapper `roomKind` ile `replyTo` bastırır.

## Migration Plan

1. Contracts: `replyTo` + `createChatMessageSchema.parentId`; PATCH alias ayrımı.
2. API: include parent, `toMessage` `replyTo`, `createChat` parent doğrula; Bruno create quote örneği. Migration yok.
3. Panel: outbox `parentId`, `matchesInFlight`, `writeConfirmed` kind, hover Reply, banner, quote bar, `applyMessageUpdated` çocuk yaması, i18n.
4. Rollback: `parentId` dolu chat satırları zararsız kalır (eski API yok sayardı / 409); yeni istemci `replyTo` bekler — contracts+api+panel birlikte deploy. Veri geri dönüştürme yok.

## Open Questions

Yok.
