# Design

## Context

Mesajlar bugün HTTP ile oluşturulup listeleniyor; panel TanStack Query cache'ini yalnız kendi create cevabıyla güncelliyor. `RoomParticipant` yalnız `PRIVATE` ve `GROUP` odalarında var; workspace odalarında participant satırı yok ve mevcut mark-read bu odaları reddediyor. Oda görünürlüğü `loadVisibleRoom` üzerinden proje üyeliği veya doğrudan katılımcılık ile belirleniyor. Mesajlar değiştirilemiyor.

API ve panelde Socket.IO bağımlılığı yoktur. Redis yalnız bildirim özelliği açıldığında kullanılıyor; üretim Swarm tanımı API'yi bugün tek replica çalıştırıyor. Aynı origin `/api/v1` HTTP trafiği nginx ve Vite proxy'lerinden geçiyor. Kalıcı şema alanları ve migration kuralları delta spec'lerde tanımlıdır (`room-messages`, `workspace-rooms`). Bkz. proposal.md.

## Goals / Non-Goals

**Goals:**

- WebSocket'i veri kaynağı değil, kalıcı PostgreSQL durumunun düşük gecikmeli taşıyıcısı yapmak.
- Mesaj sırasını ve okuma imlecini saat hassasiyetinden bağımsız, deterministik tutmak.
- Aktif oda mesaj payload'ı ile arka plan oda badge güncellemelerini ayırmak.
- Okuma cursor'unu tüm oda türlerinde `RoomParticipant` üzerinde tutmak.
- Yazmayı HTTP üzerinde tutup, başarılı commit sonrasında canlı event yayınlamak.

**Non-Goals:**

- Mesaj düzenleme, silme, typing indicator, presence veya delivery/read receipt kullanıcı listesi.
- Workspace veya room-level ACL, erişim yönetim modeli, canlı `access.revoked` eventleri.
- Push notification veya işletim sistemi bildirimi göndermek.
- Thread bazında ayrı unread cursor tutmak; badge oda düzeyinde mesaj sayısıdır.
- Transactional outbox tablosu veya arka plan dispatcher.
- Mevcut veriyi backfill etmek; geliştirme/lokal ortamda DB hard reset yeterlidir.

## Decisions

### Implementation overview

```mermaid
sequenceDiagram
  participant Panel
  participant HttpApi as HTTP API
  participant Db as PostgreSQL
  participant Gateway as Rooms gateway
  participant Other as Other clients

  Panel->>HttpApi: POST /rooms/:id/messages
  HttpApi->>Db: tx: bump sequence, insert Message
  Db-->>HttpApi: committed
  HttpApi->>Gateway: emit message.created + room.unread.updated
  HttpApi-->>Panel: Message (sequence)
  Gateway-->>Panel: message.created (if subscribed)
  Gateway-->>Other: room.unread.updated (user channel)
  Panel->>HttpApi: PATCH /rooms/:id/read {throughSequence}
  HttpApi->>Db: max(lastReadSequence)
  HttpApi->>Gateway: room.read.updated
  Gateway-->>Other: room.read.updated
```

```mermaid
flowchart LR
  subgraph persist [PostgreSQL]
    Room["Room.lastMessageSequence"]
    Message["Message.sequence / lastActivityAt"]
    Participant["RoomParticipant.lastReadSequence"]
  end
  subgraph api [API]
    Messages["MessagesService"]
    Rooms["RoomsService mark-read / directory"]
    Gw["Rooms gateway"]
  end
  subgraph panel [Panel]
    Socket["Socket composable"]
    Cache["TanStack Query caches"]
    Badge["Directory badges"]
  end
  Messages --> Room
  Messages --> Message
  Messages -->|"after commit"| Gw
  Rooms --> Participant
  Rooms -->|"after commit"| Gw
  Gw --> Socket
  Socket --> Cache
  Socket --> Badge
  Rooms --> Badge
```

### Why write over HTTP, fan-out over WebSocket

Mesaj oluşturma `POST /rooms/:id/messages` ile kalır. HTTP yazma yolu Zod DTO, problem+json hataları, Bruno, oturum/guard ve Prisma transaction ile aynı sözleşmeyi kullanır. WebSocket yalnız fan-out taşır: bağlı istemcilere `message.created` / unread / read. Yazmayı WS'e taşımak ikinci bir validation/auth yüzeyi açar; HTTP cevabı olmadan istemci optimistic/error akışı da zayıflar. Kaçan canlı event reconnect + directory ile toparlanır.

### Commit-then-emit (no outbox)

Mesaj create tek transaction'da sequence + message yazar. Commit başarılıysa gateway emit edilir; rollback veya exception'ta emit yok. Ayrı `RealtimeOutbox` tablosu yoktur. Commit ile emit arasında process ölürse canlı event kaçabilir; panel reconnect/directory ile authoritative state'e döner. Client `message.id` ile HTTP cevabı ve WS event'ini dedupe eder.

### Oda sırası ve okuma durumu

Şema alanları, unique/indeks ve cascade kuralları `room-messages` ve `workspace-rooms` delta spec'lerindedir. Ayrı `RoomReadState` tablosu yoktur; cursor `RoomParticipant.lastReadSequence`'tir.

Workspace `ANNOUNCEMENT`/`CHAT` için her proje üyesine cursor-only participant satırı yazılır (`MEMBER`, hide yok). Directory workspace odalarında participant listesini expose etmez. Görünürlük proje üyeliği ile kalır.

Unread, `sequence > lastReadSequence AND authorId != userId` toplu sorguyla türetilir; ikinci sayaç saklanmaz.

### Participant satırı ne zaman oluşur

- Proje üyeliği kabulünde mevcut workspace odaları: `lastReadSequence = room.lastMessageSequence`.
- Yeni workspace odası: mevcut üyelere `lastReadSequence = 0`.
- Private/group create/add: güncel oda sequence'i.
- Üyelik/participant silinince cascade; canlı revocation event'i yok.

### Mesaj, emit ve socket

Announcement root listesi `(lastActivityAt desc, id desc)`. Reply yalnız kökün `lastActivityAt` değerini günceller.

Alıcılar: workspace → proje üyeleri; private/group → katılımcılar. Emit sonrası absolute unread/read eventleri `user:{id}` kanalına gider.

Gateway `/rooms` + `/socket.io`. Handshake `auth.token`. Socket yalnız `user:{userId}` kanalına girer; aktif oda `room.subscribe` ile `loadVisibleRoom` sonrası `room:{roomId}` alır.

`PATCH /rooms/:id/read` isteğe bağlı `throughSequence`; monotonic max upsert. Panel yalnız aktif route + görünür belge iken debounce mark-read gönderir.

### Panel cache ve reconnect

- `message.created` → infinite-query (id dedupe); reply + thread reorder.
- `room.unread.updated` / `room.read.updated` → directory oda satırı.
- reconnect → directory refetch + aktif oda yeniden subscribe + mesaj invalidate.

### Proxy ve çoklu instance

`WS_BASE_URL` isteğe bağlı (same-origin). Vite/nginx `/socket.io` upgrade. Çoklu replica: `REALTIME_REDIS_ENABLED` + `REDIS_URL` (emit'in tüm instance socket'lerine ulaşması için).

## Risks / Trade-offs

- [Commit sonrası emit kaçabilir] → Reconnect + directory authoritative; badge/mesaj HTTP ile toparlanır.
- [Büyük projede çok sayıda kişisel unread eventi] → Toplu count; yalnız room id + sayı.
- [Workspace participant satır sayısı] → Cursor için kabul; directory expose etmez.
- [Sequence oda satırında hotspot] → Kısa tx + unique `(roomId, sequence)`.
- [Socket token bayat] → `exp` kapatır; refresh + reconnect.

## Migration Plan

Şema tanımı delta spec'lerdedir. Uygulama sırası:

1. Create-only migration üret (`db:create-migration`); hand-edit yok, migrate apply yok. Outbox/RoomReadState yoksa eklenmez; varsa kaldırılır.
2. Lokal/dev: DB hard reset (backfill yok).
3. API/contracts/panel aynı sürümde.
4. Replica > 1 öncesi Redis adapter.

Rollback: panel HTTP'ye dönebilir; migration geri uygulanmaz.
