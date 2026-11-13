# Proposal

## Why

Mesajın kalıcı id’si var, paylaşılabilir adresi yok. `/rooms/:roomId/messages/:messageId` odaya dönüp `messageId`’yi atıyor; mention bildirimi `roomId` ve `messageId` taşıyor ama satır gezdirmiyor. Bir mesajı kopyalayıp aynı satıra inmek mümkün değil.

## What Changes

- `GET /messages/:id` eklenir. Görünürlük oda okuma ile aynıdır. Cevap mevcut `messageSchema` ( `parentId`, `roomId` dahil). Yeni tablo, alan veya migration yoktur.
- `/rooms/:roomId/messages/:messageId` artık redirect değildir. Aynı oda ekranı açılır; `messageId` odaklanır. URL’deki oda, mesajın `roomId`’si değilse kanonik path’e `replace` edilir.
- Sohbet, özel ve grup odasında odak **around penceresidir**: 20 older + hedef + 20 newer, üstte ve altta ayrı load more, inişten sonraki canlı mesajlar ayrı şerit. En yeniden hedefe yürümek yoktur. Normal `/rooms/:roomId` ilk boyası (en yeni sayfa, tek load older) değişmez.
- Thread odasında hedef kök veya cevaptır. Kök kartı gösterilir; cevapsa `showAll` açılır ve satıra inilir. Listede karta tıklamak hâlâ rota değiştirmez.
- Commit olmuş her mesajın zaman etiketi permalink’tir. Tık clipboard’a tam URL yazar ve path’i günceller. Outbox satırında link yoktur.
- `message.mentioned` zil satırına basınca popover kapanır, bildirim okundu olur, permalink açılır. Göz ikonu yalnız okundu yapar. `project.member_joined` gezdirmez.
- Odak sohbetinde okundu, görünen en yüksek `sequence`’e kadar ilerler (boşluktaki mesajlar dahil).

**Non-goals:** mesaj düzenleme/silme, `around` sorgu parametresi, bildirim listesi rotası, join bildirimine gezinme, email/SMS paylaşım, outbox için sahte id.

`design.md` odak açılışı, around/live ayrımı ve zil tıklamasını diyagramla göstermelidir.

## Capabilities

### New Capabilities

- (yok)

### Modified Capabilities

- `room-messages`: Yetkili çağıran tek mesajı `GET /messages/:id` ile okur.
- `panel-directory-shell`: Mesaj path’i oda ekranını odakla açar; sohbet around + live; thread seek; zaman etiketinden kopyalama.
- `notification-inbox`: `message.mentioned` satırı permalink açar ve bildirimi okundu yapar.

## Impact

- `apps/api`: `messages` read-by-id, Bruno. Prisma şeması değişmez.
- `@abinest/contracts`: gerekirse tek mesaj okuma için mevcut `messageSchema` yeter; yeni persist şekli yoktur.
- `apps/panel`: router (redirect kalkar), `RoomView` / `MessageStream` / `ThreadList` / `ThreadCard`, zil satırı, i18n, clipboard.
- Realtime ve dizin okundu uçları aynı kalır; odak cache anahtarları `rooms.messages(roomId)` ile karışmamalıdır.
