# Proposal

## Why

Oda ekranları yalnız HTTP ile çalıştığı için başka bir kullanıcının gönderdiği mesaj, thread cevabı ve okunmamış sayısı sayfa yenilenmeden görünmüyor. Mesaj akışının canlı olması ve dizin badge'lerinin bağlantı kayıpları ile çoklu cihazlarda doğru kalması gerekiyor.

## What Changes

- Kimliği doğrulanmış panel oturumu için kullanıcıya özel ve aktif odaya özel WebSocket akışları eklenir; oda aboneliği sunucu tarafında mevcut görünürlük kurallarıyla doğrulanır.
- Yeni mesaj ve thread cevapları commit sonrasında canlı event olarak iletilir; istemci mesaj sorgu cache'ini idempotent günceller.
- Her mesaj oda içinde monoton artan bir sıra değeri alır; okuma imleci `RoomParticipant.lastReadSequence` üzerinden tutulur.
- Workspace `ANNOUNCEMENT`/`CHAT` odalarında da her proje üyesi için participant satırı oluşturulur; bu satır yalnız okuma cursor'u içindir (hide ve room-ACL yok).
- Dizin her görünür oda için kesin `unreadCount` döndürür. Canlı kullanıcı eventi badge'i günceller, ilk yükleme ve reconnect ise HTTP diziniyle yeniden uzlaştırır.
- Oda ekranda ve belge görünürken istemci görüntülediği son sıraya kadar okundu işaretler; okuma sonucu aynı kullanıcının diğer socket'lerine yayılır.
- Announcement thread'leri son kök veya cevap aktivitesine göre sıralanır; cevaplar da oda unread sayısına dahil edilir.
- Mesajlar değiştirilemez kalır; bu değişiklik message update/edit davranışı eklemez.
- Room-level ACL ve canlı access-revocation eventleri bu değişikliğin dışındadır.
- Mesaj yazımı HTTP `POST` ile kalır; başarılı transaction commit sonrasında gateway emit eder. Ayrı `RealtimeOutbox` tablosu yoktur; kaçan canlı event reconnect/directory ile toparlanır.
- **Database:** Prisma şemasına `Room.lastMessageSequence`, `Message.sequence` / `Message.lastActivityAt`, `RoomParticipant.lastReadSequence` eklenir. Delta spec'ler her alan, indeks, unique, nullability, default, cascade ve migration/hard-reset kuralını requirement olarak sayar. Tarihsel backfill yoktur; lokal/dev DB hard reset ile uygulanır. Kontrol akışı `design.md` içinde Mermaid diyagramıyla gösterilir.

## Capabilities

### New Capabilities

- `realtime-room-events`: Kimliği doğrulanmış WebSocket bağlantısını, mevcut görünürlükle aktif oda aboneliğini, kullanıcıya özel unread/read eventlerini ve reconnect uzlaştırmasını tanımlar.

### Modified Capabilities

- `room-messages`: Mesaj/oda sıra alanları, commit-sonrası canlı oluşturma eventi, thread aktivite sırası.
- `workspace-rooms`: `RoomParticipant` okuma imleci şeması, unread/mark-read davranışı, workspace cursor participant yaşam döngüsü.

## Impact

- `apps/api`: WebSocket gateway/modülü, JWT handshake, mesaj transaction + commit-sonrası emit, participant cursor, dizin unread.
- `apps/panel`: Socket yaşam döngüsü, cache güncellemeleri, unread badge, reconnect.
- `packages/contracts`: Event ve sıra/okuma şemaları.
- `apps/api/prisma`: Yukarıdaki şema değişiklikleri; create-only migration + hard reset (backfill yok).
- Bağımlılıklar: NestJS Socket.IO, panel Socket.IO client; çoklu instance için Redis adapter.
