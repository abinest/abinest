# Proposal

## Why

Kabuk açıkken yeni unread ve mention sessiz geliyor; rozet 60 saniyeye kadar gecikebiliyor ve kullanıcı bakmadığı odadaki mesajı kaçırıyor. Hesaba bağlı ses tercihi, oda sessizi ve anlık unread kancası olmadan ding güvenilir değil.

## What Changes

- Generic `user_preferences` tablosu: `(userId, key)` unique, `value` Json, cascade. Bu change `notifications.soundMode`, `notifications.soundId`, `notifications.mentionSoundId` yazar. Satır yoksa default. Tema/dil/availability taşınmaz. Delta spec her kolon, unique, indeks, cascade, create-only migration ve backfill yokluğunu sayar.
- Self `PublicUser` login/`GET /auth/me`/self yazma cevaplarında `preferences` bag taşır (default’lar dolu). `PATCH /auth/me/preferences` kısmi upsert. Panel hydrate bir kez çeker; poll yok.
- `RoomParticipant.mutedAt` (`DateTime?`, default null). `hiddenAt` değişmez. Mute her kind’de geçerlidir; private mesaj mute’u temizlemez. Dizin ve oda GET çağıranın `mutedAt` değerini verir. `PATCH /rooms/:id/mute { muted }` hide’dan ayrıdır.
- **BREAKING** `room.unread.updated` `mentioned: boolean` taşır. Mute yazınca kişisel `room.mute.updated` yayınlanır.
- `/profile` Bildirimler kartı: mod (`ALL` / `MENTIONS` / `SILENT`), genel ses, mention sesi, dinle. Oda header’ında sessize al. Ding: seçili iki MP3 preload, 400 ms batch + 3 sn cooldown, mention öncelikli, mute mention’ı deler, foreground oda sessiz. Katalog: `bounce`, `buton`, `cash`, `connect`, `glass`, `pop` (default `pop`) in `apps/panel/public/sounds/<id>.mp3`.
- `design.md` zorunludur: tercih okuma/yazma, mute, unread→ses ve coalesce akışını Mermaid ile gösterir.

**Non-goals:** OS Notification API; `DO_NOT_DISTURB` sesi kesmez; tema/dil preferences tablosuna; ses blob’u DB/S3; kullanıcı yüklemeli ses; dizin mute ikonu; zil poll’undan ses; `project.member_joined` sesi; edit ile eklenen mention sesi; oda başına ayrı dosya; volume; cooldown’u kullanıcı ayarı.

## Capabilities

### New Capabilities

- `user-preferences`: generic preference satırları, kapalı key seti, self bag, `PATCH /auth/me/preferences`, login’de bir kez.
- `notification-sound`: katalog, preload, mod+iki ses+mute+foreground kuralları, batch/cooldown, profil kartı, oda header mute, autoplay unlock.

### Modified Capabilities

- `user-profile`: `/profile` Bildirimler kartı; self `PublicUser` `preferences` içerir.
- `workspace-rooms`: `mutedAt`, mute yazması, dizin/oda GET, hide ayrı kalır.
- `realtime-room-events`: unread `mentioned`; `room.mute.updated`.

## Impact

- `@abinest/contracts`: preference bag/keys/patch, sound catalog, `mentioned`, mute input/event, dizin/oda `mutedAt`.
- `apps/api/prisma`: `UserPreference` + `RoomParticipant.mutedAt`; create-only migration; backfill yok.
- `apps/api`: preferences servisi, mute uç, unread `mentioned`, mute event, test, Bruno.
- `apps/panel`: profil kartı, header mute, ding composable, `public/sounds/*.mp3`, TR/EN. Naive default tema; `themeOverrides` yok.
- `design.md` diyagramı olmadan apply yok.
