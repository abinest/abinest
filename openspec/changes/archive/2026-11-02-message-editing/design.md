# Design

## Context

See proposal.md — Why. `MessagesService` create transaction’ı sequence + `Message` + `MessageMention` yazar; commit sonrası `emitMessageCreated` ve `room.unread.updated`, sonra `MentionNotifier.messageMentioned`. `messageSchema` ve `toMessage` `editedAt` taşımaz. Controller’da PATCH yoktur. Realtime union yalnız `message.created`. `useRealtimeRooms` kalan olayları create sayıp `prependConfirmedMessage` yazar; `message.updated` bugün ikinci kopya ekler. Compact composer `MessageComposer` outbox’a send eder; thread kök formu `ThreadList` tepesinde, cevap formu `ThreadCard` içindedir. `updatedAt` duyuru cevabında kök `lastActivityAt` güncellenince de değişir; “düzenlendi” için ayrı alan gerekir.

## Goals / Non-Goals

**Goals:**

- `PATCH /messages/:id` + nullable `editedAt` + mention index farkı + `message.updated`.
- Panel’de hover kalem, composer düzenleme kipi, satırda “düzenlendi”, cache’de id ile yerinde replace.

**Non-Goals:**

- Mesaj silme, sürüm geçmişi, ETag, dokunmatik / klavye-odaklı kalem, outbox’a edit girişi, `lastActivityAt` / unread yan etkisi.

## Decisions

### editedAt, updatedAt değil

Prisma `Message.editedAt DateTime?`. Yalnız trim sonrası `title` veya `body` gerçekten değişince yazılır. `updatedAt` `@updatedAt` olarak kalır.

Alternatif: `updatedAt != createdAt` — kök `lastActivityAt` yazımı `updatedAt`’i kirletir; reddedildi.

Schema ve migration kuralları delta spec’te. Uygulama: `pnpm --filter @abinest/api db:create-migration -- --name message-edited-at`. Backfill yok; mevcut satırlar null.

### PATCH /messages/:id

`GET /messages/:id` ile aynı kaynak. Body’de `parentId` yok.

- Chat / private / group / duyuru cevabı: `createChatMessageSchema` (`body` 1–4000).
- Duyuru kökü: `createAnnouncementRootSchema` (`title`, isteğe bağlı `body`).

`MessagesService.update`: `findUnique` → yoksa `MESSAGE_NOT_FOUND` → `loadVisibleRoom` → `archivedAt` ise `ROOM_ARCHIVED` → `authorId !== caller` ise `MESSAGE_NOT_FOUND` (yeni yetki kodu yok). Kind’e göre alanlar create ile aynı şekilde doğrulanır.

No-op: trim(`title`)+trim(`body`) stored ile eşitse transaction yazılmaz, mention dokunulmaz, olay yok, mevcut `toMessage` döner.

Eşzamanlı iki PATCH last-write-wins; version kolonu yok.

```mermaid
sequenceDiagram
  participant Panel
  participant API as MessagesService
  participant DB
  participant RT as RealtimePublisher
  participant Notify as MentionNotifier

  Panel->>API: PATCH /messages/:id
  API->>DB: load message plus room
  alt not author or hidden or archived or invalid
    API-->>Panel: 404 or 409 or 422
  else title and body unchanged
    API-->>Panel: current message
  else content change
    API->>API: parse mentions
    alt MENTION_INVALID
      API-->>Panel: 422
    else valid
      API->>DB: tx update body title editedAt replace MessageMention
      API->>RT: emitMessageUpdated
      API->>Notify: fan-out only added targets
      API-->>Panel: message with editedAt
    end
  end
```

### Mention replace ve fark bildirimi

Transaction içinde eski `MessageMention` satırları okunur, `buildMentionRows` yeni gövdeye uygulanır, `deleteMany` + `createMany`. Rollback eski index’i bırakır.

Fan-out: mevcut `MentionNotifier.resolveTargets` eski satırlar ve yeni satırlar için çağrılır. Bildirim yalnız `newTargets \ oldTargets`. `@everyone` eklenince expansion’daki yeni kişiler alınır. Çıkan kişinin `Notification` satırı silinmez.

`NOTIFICATION_ENABLED` false ise index yine yazılır.

### message.updated, prepend değil

Contracts:

```
{ type: "message.updated", roomId, message }
```

`message` tam `messageSchema` (`editedAt` dahil). `threadId` / `threadLastActivityAt` yok; thread sırası oynamaz. `RealtimePublisher.emitMessageUpdated` oda kanalına yazar. Unread emit yok.

`useRealtimeRooms` `type` ile dallanır. `message.updated` `replaceConfirmedMessage` ile şu cache’lerde id eşleşen satırı değiştirir: `rooms.messages`, `messages.older`, `messages.newer`, `messages.detail`, `messages.replies`. Yoksa no-op (satır ekranda değil). `message.created` prepend yoluna düşmez.

Reconnect `rooms.messages(roomId)` yanında `["messages"]` prefix’ini de invalidate eder; around / detail / replies kaçan edit’i HTTP ile alır.

HTTP PATCH cevabı ve sonraki event aynı id: tek kopya.

Düzenleme açıkken gelen `message.updated` (diğer sekme) satırı günceller, composer taslağını ezmez.

### Panel düzenleme kipi

Yazar id `auth.me`. Kalem Lucide, satır hover’ında sağ kenar, `aria-label` locale. Outbox / in-flight satırda ve `readOnly` (arşiv) odada yok.

Sohbet: `MessageStream` alt `MessageComposer` `mode=edit`. Duyuru: `ThreadCard` iç composer (kökte title+body, cevapta body). `ThreadList` tepedeki yeni kök formu edit olmaz.

Aynı anda bir hedef. Yeni mesaj taslağı kenara alınır; vazgeç ve başarılı kayıt geri koyar. Kaydet `useMutation`, kontrol meşgul, hata composer’da `NText`, `useMessage().success` yok. Outbox `enqueue` çağrılmaz.

Oda değişimi / çıkış / reload edit kipini düşürür; `beforeunload` yok.

```mermaid
stateDiagram-v2
  [*] --> Compose: room open
  Compose --> Edit: pencil on own confirmed row
  Edit --> Compose: cancel
  Edit --> Saving: submit valid patch
  Saving --> Edit: 4xx or network
  Saving --> Compose: 200
  Edit --> Compose: leave room or sign out
```

```mermaid
flowchart TD
  Hover["hover own confirmed row"] --> Pencil["edit control right edge"]
  Pencil --> Kind{room kind}
  Kind -->|CHAT PRIVATE GROUP| Bottom["MessageStream composer edit mode"]
  Kind -->|ANNOUNCEMENT root or reply| Card["that ThreadCard composer"]
  Bottom --> Banner["editing plus first line plus cancel"]
  Card --> Banner
  Banner --> Save["PATCH /messages/:id"]
  Save -->|ok| Row["replace row body plus edited label"]
  Save -->|fail| Banner
```

`replaceConfirmedMessage` HTTP `onSuccess` ve socket’te ortak. `editedAt` dolu satırda gövde sonunda küçük locale etiket; zaman permalink’inin yerini almaz.

## Risks / Trade-offs

- [Last-write-wins] → iki sekme son kaydı tutar. Mitigation: version yok; composer diğer sekmenin event’iyle ezilmez.
- [Kaçan edit, around cache] → yalnız `rooms.messages` invalidate yetmez. Mitigation: reconnect `messages` prefix.
- [created handler updated’i prepend eder] → çift satır. Mitigation: discriminated union önce `message.updated`.
- [Mention display text değişir, id aynı] → body string değişir, `editedAt` yazılır, bildirim yok. Beklenen.
- [Rozet edit’te artmaz] → arka plandaki kullanıcı düzeltmeyi oda açınca görür. Ürün kararı.

## Migration Plan

1. `messageSchema.editedAt` + `messageUpdatedEventSchema` + union.
2. Prisma `editedAt` + create-only migration; `toMessage` map.
3. `MessagesService.update` + notifier fark + `emitMessageUpdated` + Bruno `patch.bru`.
4. Panel API, cache replace, composer kipi, kalem / etiket, i18n.
5. Rollback: migration uygulanmadıysa kolon yok; uygulandıysa kolon null kalır, PATCH kaldırılır, panel kalemi gizler. Veri geri dönüştürme yok.
