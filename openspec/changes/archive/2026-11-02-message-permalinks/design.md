# Design

## Context

See proposal.md — Why. `GET /rooms/:id/messages` imleç sayfası (sohbet `createdAt:desc`, announcement kökleri). Tek mesaj okuma yok. `/rooms/:roomId/messages/:messageId` `rooms` rotasına redirect eder, `messageId` düşer. `MessageStream` tek yönlü infinite query + `pinToBottom`; realtime `prependConfirmedMessage` ile `queryKeys.rooms.messages(roomId)` başına yazar. `routeActiveRoomId` yalnız `route.name === "rooms"`. `findThreadRoot` sayfa yürür, çağrılmaz. Mention `data` zaten `roomId` + `messageId`. Prisma değişmez.

## Goals / Non-Goals

**Goals:**

- `GET /messages/:id` + mevcut listenin iki yönü ile around pencere.
- Aynı `RoomView`; path odak taşır.
- Zil mention satırı aynı path’e gider.

**Non-Goals:**

- Yeni `around=` sorgu alanı, yeni persist, bildirim listesi rotası.

## Decisions

### Read-by-id, listReplies erişimi

`MessagesService.get(userId, id)`: `findUnique` → yoksa `MESSAGE_NOT_FOUND` → `loadVisibleRoom(userId, message.roomId)` → `toMessage`. Controller `GET messages/:id`. Bruno `bruno/messages/get.bru`. Contracts’ta yeni şekil yok.

Alternatif: oda path’i `GET /rooms/:roomId/messages/:id` — URL’deki yanlış oda sunucuda 404 olur; kanonik `replace` için mesajın gerçek `roomId`’si lazım. Reddedildi.

### Router: redirect kalkar, aynı view

```
rooms          /rooms/:roomId
room-message   /rooms/:roomId/messages/:messageId
```

İkisi `RoomView`. `RouterView` `key` yalnız `roomId`. `routeActiveRoomId` `rooms` ve `room-message` için `params.roomId` döner (subscribe, mark-read, foreground). Dizin satırı hâlâ `{ name: "rooms" }`.

Alternatif: query `?message=` — login `redirect` çalışır ama mevcut path rezerve ve paylaşım semantiği zayıf. Reddedildi.

### Around: üç istek, ayrı cache

Yeni `around=` yok. Odakta:

1. `GET /messages/:id`
2. `list(roomId, { limit: 20, cursor: id, sort: "createdAt:desc" })` → older
3. `list(roomId, { limit: 20, cursor: id, sort: "createdAt:asc" })` → newer

Anahtarlar: `queryKeys.messages.detail(id)`, `messages.older(roomId, id)`, `messages.newer(roomId, id)`. `rooms.messages(roomId)` yalnız `/rooms/:roomId` stream’i. Reconnect invalidate around’u silmez. `live` yerel dizi (inişten sonra `message.created` / outbox).

Ekran: `older` (asc) + target + `newer` + (newer.hasMore ? load-newer : ∅) + live. `pinToBottom` yalnız newer bitişikken ve kullanıcı live dibindeyse.

```mermaid
flowchart TD
  URL["/rooms/:roomId/messages/:messageId"] --> GetMsg["GET /messages/:id"]
  GetMsg -->|404 MESSAGE_NOT_FOUND| ErrMsg["errors.MESSAGE_NOT_FOUND"]
  GetMsg -->|404 ROOM_NOT_FOUND| ErrRoom["errors.ROOM_NOT_FOUND"]
  GetMsg -->|roomId mismatch| Replace["replace kanonik path"]
  Replace --> GetMsg
  GetMsg -->|ok| Kind{room.kind}
  Kind -->|CHAT PRIVATE GROUP| Around["older + target + newer paralel"]
  Kind -->|ANNOUNCEMENT + parentId| ThreadReply["kok karti + showAll + kaydir"]
  Kind -->|ANNOUNCEMENT + kok| ThreadRoot["kok karti + kaydir"]
  Around --> Render["scroll + focus class"]
  ThreadReply --> Render
  ThreadRoot --> Render
  Around --> Live{"newer.hasMore?"}
  Live -->|yes| Bucket["message.created -> live[]"]
  Live -->|no| Append["message.created -> newer"]
```

Alternatif: en yeniden walk — spec yasaklar. Alternatif: tek `around` envelope — üç mevcut uç yeterli.

### Thread seek

GET cevapsa `parentId` kök. `ThreadList` o kökü ilk sayfada yoksa GET kök ile cache’e koyar, karta kaydırır. Cevap: `showAll`, replies sayfalarını hedef görünene kadar, satıra kaydır. `findThreadRoot` kullanılmaz (kök listesinde cevap yok).

### Realtime ve okundu

`useRealtimeRooms` chat `message.created`: odak + `newer.hasMore` ise `live`; aksi halde mevcut prepend (`rooms.messages` veya newer). Mark-read görünen max `sequence` (live dahil). Foreground permalink rotasını da oda sayar.

```mermaid
sequenceDiagram
  participant Bell as NotificationBell
  participant Router
  participant Room as RoomView
  participant API

  Bell->>Bell: markRead mention id
  Bell->>Router: close + /rooms/r/messages/m
  Router->>Room: room-message
  Room->>API: GET /messages/m
  Room->>API: GET room
  alt chat
    Room->>API: list desc cursor=m
    Room->>API: list asc cursor=m
    Room->>Room: scroll focus, pin off
  else thread reply
    Room->>API: list replies until m
    Room->>Room: showAll + scroll
  end
```

### Zaman etiketi ve zil

Onaylı satırda zaman `RouterLink` `room-message`. Primary click: `clipboard` tam origin+path, path güncelle, `useMessage().success` kopya i18n. Outbox link değil. Join kopya kalıbı (`navigator.clipboard`).

Zil: mention satır tık → popover kapat, `markRead`, `push` permalink. Mark fail olsa da gezin; hata destinasyonda `NText`. Göz `@click.stop`, yalnız mark. Join satırı inert.

## Risks / Trade-offs

- [Prisma cursor `createdAt` + id tie-break] → `orderBy` zaten `{ createdAt, id }`; around her iki yönde aynı.
- [Reconnect `rooms.messages` invalidate] → around ayrı key; live event ile devam.
- [Yanlış `name === "rooms"`] → `room-message` de aktif oda sayılmazsa subscribe/mark-read düşer. Mitigation: `routeActiveRoomId` her iki ad.
- [Clipboard izin reddi] → `errors.unknown` (join link ile aynı).

## Migration Plan

1. API `GET /messages/:id` + Bruno + service spec.
2. Panel router, around stream, thread seek, zaman linki, zil.
3. Rollback: route’u tekrar redirect yap, GET’i kapat; veri migration yok.

## Open Questions

Yok.
