# Proposal

## Why

`message.mentioned` satırları üyelik bildirimleriyle aynı zilde duruyor. Mention bir odaya aittir; dizin araç çubuğu oda ağacının hemen üstündedir. Zil, mention ile üyelik olayını aynı rozet ve aynı listede saydığı için ikisi birbirinin sayfasını doldurur.

## What Changes

- Dizin araç çubuğunda, arama ikonunun hemen solunda bir `@` kontrolü açılır. Yalnız `message.mentioned` satırlarını gösterir. Okunmuş ve okunmamış aynı listede, yeniden eskiye durur. Sekme yoktur. Okunmamış satır temanın vurgu rengindedir. Okunmuş satır soluktur. Göz ikonu okunmamış satırda kalır, mesaja gitmeden okundu yapar ve satırı listede bırakır.
- Satırın ikinci satırı, kabuğun yüklediği dizindeki etikettir: kanal, duyuru ve grupta oda adı, özel odada karşı kişinin adı. Bildirim kaydına oda adı yazılmaz. Özel odanın kayıtlı adı `private` gösterilmez.
- Satıra basmak kutuyu kapatır, bildirimi okundu yapar ve `/rooms/:roomId/messages/:messageId` açar. Göz rotayı değiştirmez.
- Zil `message.mentioned` satırını listelemez ve rozetine katmaz. Üyelik ve sonraki genel türler zilde, okunmamış ve okunmuş sekmeleriyle kalır. Zil satırı mesaj rotası açmaz.
- `GET /notifications` `filter[type]` ve `filter[excludeType]` kazanır. İkisi birlikte gönderilirse istek reddedilir. İkisi de yokken mevcut tüm türler davranışı durur. `filter[unread]` aynı kalır ve tür süzgeciyle birlikte uygulanır.
- Prisma şeması, migration ve bildirim fan-out verisi değişmez. `data` hâlâ `messageId`, `roomId`, `mentionKind` taşır.

**Non-goals:** kayıtlı İngilizce başlığı yerelleştirmek, mesaj gövdesinden parça göstermek, bildirim listesi rotası, gözü kaldırmak, `project.member_joined` için gezinme, email/SMS.

`design.md` iki kutunun isteklerini, rozet sayımını ve dizin etiketinin nasıl çözüldüğünü diyagramla göstermelidir.

## Capabilities

### New Capabilities

- (yok)

### Modified Capabilities

- `notification-inbox`: Liste türe göre süzülür. Zil mention dışlar. `@` kutusu karışık mention listesi, vurgu rengi, göz, dizin etiketi ve permalink açar.
- `panel-directory-shell`: `@` kontrolü dizin araç çubuğunda, arama ikonunun hemen solundadır. Dar ekranda dizin çekmecesinin içindedir.

## Impact

- `@abinest/contracts`: `notificationListFilterSchema` iki opsiyonel tür alanı. Yeni persist şekli yoktur.
- `apps/api`: `NotificationService.listForUser` where koşulu, service spec, `bruno/notifications/list.bru`. Mark-read ucu aynı kalır.
- `apps/panel`: araç çubuğuna mention popover, `notificationsApi.list` tür parametresi, ayrı query anahtarları, zil sorgularından mention çıkarma, `en`/`tr` metinleri. Dizin sorgusu etiketi çözmek için yeniden kullanılır. `useNotificationNavError` kalır.
