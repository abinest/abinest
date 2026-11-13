# Proposal

## Why

Yazılan mesajın yazım hatası veya eksik mention’ı düzeltmenin yolu yok. `room-messages` kasıtlı olarak create sonrası `title` / `body` / `parentId` değiştirmeyi kapalı tutuyor; kullanıcı silip yeniden yazmak zorunda kalır, permalink ve mention indeksi kopar.

## What Changes

- Prisma `Message` modeline nullable `editedAt` eklenir. Mevcut satırlar null kalır; backfill yoktur. Migration yalnız create-only script ile üretilir. `id`, `authorId`, `roomId`, `parentId`, `sequence` ve `lastActivityAt` düzenlemede değişmez. Delta spec her şema alanını saymalıdır.
- **BREAKING (API şekli):** list, get, create cevapları ve `messageSchema` `editedAt` taşır (`string datetime | null`).
- Yazar, gördüğü ve arşivli olmayan odadaki kendi mesajını `PATCH /messages/:id` ile günceller. Süre sınırı yoktur. Sohbet / özel / grup / duyuru cevabında gövde; duyuru kökünde başlık ve isteğe bağlı gövde, create ile aynı trim ve uzunluk kuralları. Başkasının mesajı `404` / `MESSAGE_NOT_FOUND`. Görünmeyen oda `404` / `ROOM_NOT_FOUND`. Arşiv `409` / `ROOM_ARCHIVED`. Trim sonrası içerik aynıysa satır, `editedAt`, mention indeksi ve olay değişmez.
- Edit transaction’ı mention satırlarını gövdeye göre yeniden yazar (geçersiz hedef `422` / `MENTION_INVALID`, rollback). Commit sonrası yalnız **yeni** hedeflere `message.mentioned` gider; çıkan kişinin eski bildirimi durur; yazar ve zaten index’te olanlar ikinci bildirim almaz.
- Commit sonrası oda kanalına `message.updated` yayınlanır. Okunmamış sayacı ve `lastActivityAt` oynatılmaz. Silme ucu hâlâ yoktur.
- Panel: kendi onaylı satırında hover ile sağda kalem; düzenlenmiş satırda gövdenin sonunda küçük “düzenlendi”. Kalem composer’ı düzenleme kipine alır (sohbet/özel/grup: oda altı; duyuru kök ve cevap: o kartın içi). Şerit hedefi gösterir; vazgeç istek atmaz; kayıt bitene kadar kaydet meşgul, hata kutuda, başarı toast’u yok. Yeni mesaj taslağı kenara alınır, vazgeç veya başarıda geri gelir. Outbox’a düzenleme girmez. Dokunmatik jest ve klavye-odaklı kalem bu turun dışında.

`design.md` PATCH → mention yeniden yazım → `message.updated` / fark bildirimi ve panel düzenleme kipini diyagramla göstermelidir.

## Capabilities

### New Capabilities

- (yok)

### Modified Capabilities

- `room-messages`: Create sonrası immutability kalkar; `editedAt`; `PATCH /messages/:id`; list/get şekli.
- `message-mentions`: Edit’te index yeniden yazılır; bildirim yalnız yeni hedeflere.
- `realtime-room-events`: `message.updated`; reconnect ile kaçan güncelleme.
- `message-composer`: Composer düzenleme kipi, vazgeç, taslak saklama, kaydet meşgul.
- `panel-directory-shell`: Kalem, “düzenlendi”, kaynak satır işareti, sohbet vs kart composer’ı.
- `panel-feedback`: Düzenleme kaydı send’den ayrı: kontrol meşgul, hata kutuda, başarı onayı yok.

## Impact

- `apps/api`: Prisma `editedAt`, create-only migration, `MessagesService` PATCH, `MentionNotifier` fark fan-out, `RealtimePublisher.emitMessageUpdated`, Bruno `patch`.
- `@abinest/contracts`: `messageSchema.editedAt`, update DTO, `messageUpdatedEventSchema` discriminated union.
- `apps/panel`: `messagesApi.update`, `useRealtimeRooms` id ile yerinde güncelleme (prepend değil), `MessageStream` / `ThreadCard` / composer’lar, i18n.
- Dizin rozeti, sequence, permalink path ve outbox eşleşmesi değişmez.
