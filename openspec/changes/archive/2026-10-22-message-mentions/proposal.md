# Proposal

## Why

Mesaj gövdesinde `@` ile oda katılımcısını veya `@everyone` etiketlemek yok. Mention gerçeği kalıcı değil; etiketlenen kullanıcıya in-app bildirim de gitmiyor. Composer zaten TipTap markdown alanı; mention atom’u ve sunucu index’i şimdi eklenmeli.

## What Changes

- Prisma’ya `MessageMention` tablosu ve `MessageMentionKind` enum’u eklenir (`USER` | `EVERYONE`). Mesaj create transaction’ında body’deki mention token’larından satırlar yazılır. Migration create-only script ile üretilir; backfill yoktur.
- Body’de stabil token kullanılır: kullanıcı için `@[Display](user:<id>)`, global için `@everyone`. V1’de başka global mention yoktur.
- Create anında her `user:<id>` o odanın `RoomParticipant` satırı olmalı ve yazarın kendi id’si olmamalı; aksi halde mesaj oluşmaz (`422`). `@everyone` en fazla bir kez indexlenir ve o odanın participant’larını kapsar.
- Create commit’inden sonra mention hedeflerine `message.mentioned` in-app bildirimi yazılır. Yazar hariçtir. Aynı kullanıcı hem `USER` hem `@everyone` ile geçse bile tek bildirim alır.
- Görülebilir bir oda için mention aday listesi endpoint’i gelir: `@everyone` + o odanın participant’ları (yazar hariç). İlk açılışta en fazla 5 kullanıcı; sorgu ile filtre.
- `RichMessageField` `@` ile mention popover açar (aday listesi + filtre). Akış renderer’ı mention token’larını görsel mention olarak basar.
- Mesaj düzenleme/silme, `@here`, proje üyeliği üzerinden mention, email/SMS mention kanalı ve ayrı “mentions” inbox bu değişikliğin dışındadır.

## Capabilities

### New Capabilities

- `message-mentions`: Mention token’ları, `MessageMention` kalıcılığı, create doğrulaması, aday listesi, composer popover, akışta basım ve `message.mentioned` in-app fan-out.

### Modified Capabilities

- `message-composer`: Yazarlık kümesine mention eklenir; `@` popover’ı ve gönderilen body’deki stabil token şekli tanımlanır.
- `room-messages`: Mesaj create, mention doğrulamasını ve aynı transaction’da `MessageMention` yazımını kapsar.

## Impact

- `apps/api` Prisma: `MessageMention`, `MessageMentionKind`, `Message` / `User` ilişkileri, indexler, cascade. Create-only migration. `messages` create yolu, rooms aday listesi, notification fan-out (`ProjectNotifier` kalıbı). Bruno istekleri. Yeni `ErrorCode` gerekirse contracts’ta.
- `@abinest/contracts`: mention token / aday listesi / bildirim `data` şekilleri.
- `apps/panel`: `RichMessageField` TipTap mention, popover, `renderMessageMarkdown` / `MessageBody`, i18n, oda aday query’si.
- Mevcut `Notification` tablosu teslimat için kullanılır; yeni notification tablosu yoktur. `NOTIFICATION_ENABLED` kapalıysa satırlar yine yazılır, bildirim atlanır.
- `design.md` create → mention satırları → fan-out diyagramını içermelidir.
