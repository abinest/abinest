# Design

## Context

See proposal.md — Why. `GET /notifications` yalnız `filter[unread]` bilir. `NotificationBell` iki infinite query ile ilk 10 satırı okur; rozet o okunmamış sayfadır. `message.mentioned` `data` içinde `messageId`, `roomId`, `mentionKind` taşır. Oda adı yoktur. Özel odanın kayıtlı adı `private` dir. Dizin etiketi `DirectoryTree` içinde çözülür: kanal, duyuru ve grup `room.name`, özel oda `otherUser` adı ya da e-postası. `GET /directory` arşivli ve `hiddenAt` dolu odaları da döner. Ağaç onları gizler. Prisma ve mention fan-out değişmez.

## Goals / Non-Goals

**Goals:**

- Tek liste ucunda tür süzgeci. Zil ve `@` ayrı sayfa ve ayrı rozet.
- `@` karışık liste, vurgu ve soluk başlık, dizin etiketi, göz ve permalink.
- Dar çekmece, permalink satırında kapanır.

**Non-Goals:**

- Bildirim satırına oda adı yazmak. Başlığı yerelleştirmek. Ortak bir gelen kutusu bileşeni.

## Decisions

### Tür süzgeci mevcut listede

`notificationListFilterSchema` iki opsiyonel alan alır: `type` ve `excludeType`, ikisi de 1–120 karakter. İkisi birden gelirse Zod `422` `VALIDATION_FAILED`. Servis `where.type` eşitlik veya `not` yazar. `unread` ile AND. İkisi de yokken where’e tür koşulu girmez. Bruno `list.bru` bu parametreleri belgeler.

Alternatif: istemcide ilk sayfayı süzmek. On mention, üyelik satırını ve her iki rozeti bozar. Reddedildi. Alternatif: ayrı uç. İmleç ve mark-read zaten bu listededir. Reddedildi.

### Dört sorgu, ortak önek

`notificationsApi.list` `unread`’i opsiyonel yapar. Gönderilmezse `filter[unread]` gitmez.

| Anahtar | İstek |
| --- | --- |
| `notifications.bell.unread` | `unread=true`, `excludeType=message.mentioned` |
| `notifications.bell.read` | `unread=false`, `excludeType=message.mentioned` |
| `notifications.mentions` | `type=message.mentioned` |
| `notifications.mentions.unread` | `unread=true`, `type=message.mentioned` |

Eski `notifications.unread` ve `notifications.read` kalkar. Yalnız `NotificationBell` kullanıyor. Okundu yazması `["notifications"]` önekini geçersiz kılar. Zil okunmamış ve mention rozeti `refetchInterval: 60_000`. Karışık mention listesi de aynı aralıkta yenilenir. Açılış ayrıca `refetch` eder.

Alternatif: tek unread sayfasını iki bileşenin paylaşması. Sayfa karışıktır. Reddedildi.

### İki bileşen

`MentionInbox.vue` araç çubuğunda, `DirectorySearch`’in hemen solunda. `AppDirectory` sağ kümeyi `archive` solda, `@` ve arama sağda kurar. İkon `AtSign`. Erişilebilir ad aktif dilde. Popover zil ile aynı genişliktedir. Sekme yoktur.

`NotificationBell` mention permalink ve `mentionPermalink` yardımcısını bırakır. Satır tıklaması rota değiştirmez. Sekmeler `excludeType` ile dolar.

Göz ve satır tıklaması aynı `notificationsApi.markRead`. Göz `@click.stop`. Satır tıklaması `useNotificationNavError` ile hata taşır. `RoomView` zaten o metni gösterir. Başarıda `useMessage` yoktur.

Dar çekmece: permalink açan satır `navigate` yayar. `AppDirectory` bunu kabuğa iletir. Göz yaymaz.

```mermaid
flowchart TD
  toolbar["AppDirectory toolbar"] --> mention["MentionInbox"]
  footer["DirectoryFooter"] --> bell["NotificationBell"]
  mention --> mixed["GET filter type=message.mentioned"]
  mention --> badge["GET unread + type=message.mentioned"]
  bell --> bellUnread["GET unread + excludeType=message.mentioned"]
  bell --> bellRead["GET read + excludeType=message.mentioned"]
  mixed --> rows["tek liste"]
  badge --> count["rozet veya bos"]
  rows --> eye["goz: markRead, satir kalir, soluk"]
  rows --> open["satir: kapat, markRead, permalink, drawer kapanir"]
  directory["useDirectoryQuery"] --> label["ikinci satir"]
  rows --> label
```

### Dizin etiketi canlı çözülür

`mentionRoomLabel(directory, roomId)` saf fonksiyondur. `projects.workspaces.rooms` içinde `CHAT` ve `ANNOUNCEMENT` için `name`. `groupRooms` için `name`. `privateRooms` için kırpılmış ad, boşsa e-posta. `hiddenAt` ve `archivedAt` elemez. Eşleşme yoksa veya dizin hatasıysa `t("mentions.roomMissing")`. Dizin `isPending` iken ikinci satır basılmaz. Ham id ve `private` basılmaz.

Başlık `NText` `type="primary"` okunmamışta, `depth="3"` okunmuşta. Oda satırı ve saat her iki durumda `depth="3"`. Naive tema rengi kullanılır. Sabit hex yoktur.

Alternatif: fan-out anında `roomName` yazmak. Özel oda `private` kalır, yeniden adlandırmada eski ad kalır. Reddedildi.

### Satır durumları

```mermaid
sequenceDiagram
  participant User
  participant MentionInbox
  participant API
  participant Router
  User->>MentionInbox: satir
  MentionInbox->>MentionInbox: popover kapanir
  MentionInbox->>API: PATCH /notifications/:id/read
  alt mark ok
    MentionInbox->>Router: room-message
  else mark fail
    MentionInbox->>MentionInbox: navError
    MentionInbox->>Router: room-message
  end
  User->>MentionInbox: goz
  MentionInbox->>API: PATCH /notifications/:id/read
  Note over MentionInbox: rota ayni, satir listede, baslik solar
```

## Risks / Trade-offs

- [Rozet toplam değil, ilk sayfa] → Zil ile aynı `10+` kuralı. Ayrı sayım ucu yok.
- [Dizin gecikirse oda satırı bir an yok] → Başlık ve saat durur. Dizin gelince satır dolar. Hata ve kayıp oda yedek metne düşer.
- [Özel odada ikinci satır çoğu zaman yazarın adıdır] → Dizin etiketi budur. Başlık da aynı adı içerir. Kabul.
- [Panel, süzgeçsiz API’ye karşı mention’ı zilde göstermeye devam eder] → API ve panel aynı sürümde çıkar. Eski panel yeni API’de süzgeçsiz listeyi kullanmaya devam eder.

## Migration Plan

Şema ve veri değişmez. `filter[type]` ve `filter[excludeType]` eklenir. Eski isteğin cevabı aynı kalır. Panel bu süzgeçleri göndermeye başladığında zil ve `@` ayrılır. Geri almak paneli önceki liste çağrısına döndürmektir. Bildirim satırları yerinde kalır.
