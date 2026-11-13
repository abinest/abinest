# Tasks

## 1. Liste tür süzgeci

- [x] 1.1 `notificationListFilterSchema` içine opsiyonel `type` ve `excludeType` ekle (1–120). İkisi birden veya boş değer `422` `VALIDATION_FAILED` olsun. `listForUser` eşitlik ve `not` koşulunu `unread` ile AND yazsın. İkisi yokken tür koşulu yazılmasın. Service spec: yalnız mention, mention hariç, unread+type, süzgeçsiz tüm türler. Şema spec veya aynı dosyada her iki tür alanının birlikte reddi. `pnpm --filter @abinest/api test` ile bu spec geçsin.
- [x] 1.2 `bruno/notifications/list.bru` `filter[type]` ve `filter[excludeType]` parametrelerini ve ikisinin birlikte gitmeyeceğini belgelesin. Mevcut süzgeçsiz liste isteği durur.

## 2. Panel sorguları ve zil

- [x] 2.1 `notificationsApi.list` `unread`’i opsiyonel yapsın. Yoksa `filter[unread]` gitmesin. `type` ve `excludeType` gönderilsin. `queryKeys.notifications` altında `bell.unread`, `bell.read`, `mentions`, `mentions.unread` olsun. Eski `unread` ve `read` anahtarları kalksın. Okundu yazması `["notifications"]` önekini geçersiz kılsın.
- [x] 2.2 `NotificationBell` sekmeleri `excludeType=message.mentioned` ile istesin. `message.mentioned` satırı iki sekmede de görünmesin. Satır tıklaması rotayı değiştirmesin. Rozet yalnız mention dışı okunmamış ilk sayfayı saysın. Yalnız mention okunmamışken rozet boş ve Read sekmesi seçili olsun. Göz, sekme seçimi ve 60 saniye yenileme dursun.

## 3. Mention kutusu

- [x] 3.1 `mentionRoomLabel`: dizin yüklenmişken kanal, duyuru ve grupta `name`, özel odada kırpılmış ad ya da e-posta. `hiddenAt` ve `archivedAt` elemesin. Dizin hatasında veya oda yokken aktif dilde yedek metin. Ham id ve `private` dönmesin. Dizin beklerken çağıran ikinci satırı basmasın.
- [x] 3.2 `MentionInbox`: araç çubuğunda `AtSign`, tek liste `filter[type]=message.mentioned`, sekme yok, sayfa 10, daha fazla kontrolü. Okunmamış başlık `type="primary"`, okunmuş `depth="3"`. Göz satırı listede bırakır, rotayı değiştirmez, meşgul hali bitene kadar sürer, hata popover’da `errors.*`, başarı `useMessage` yok. Satır tıklaması kutuyu kapatır, okundu yapar, `room-message` açar. Mark fail olsa da gezinir ve `useNotificationNavError` dolar. `roomId` veya `messageId` yoksa rota değişmez. Rozet `mentions.unread` ilk sayfası, doluysa `10+`. Açılış ve 60 saniye yenileme. `en` ve `tr` metinleri.
- [x] 3.3 `AppDirectory` arşivi solda, `@` kontrolünü arama ikonunun hemen solunda tutsun. Permalink satırı `navigate` yayarak dar çekmeceyi kapatsın. Göz yaymasın. Giriş, kayıt ve join ekranlarında kontrol görünmesin. İçerik çerçevesine mention şeridi eklenmesin.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck` ve `pnpm --filter @abinest/panel typecheck` geçsin. Elle: zilde mention yok ve üyelik duruyor. `@` karışık listede okunmamış vurgu, okunmuş soluk, ikinci satır dizin etiketi. Göz mesaja gitmiyor. Satır permalink açıyor. Özel odada `private` yazmıyor. Dar çekmece permalink’de kapanıyor.
