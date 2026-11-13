# Tasks

## 1. API: tek mesaj okuma

- [x] 1.1 `MessagesService.get` ekle: `findUnique` yoksa `MESSAGE_NOT_FOUND`, oda görünmezse `ROOM_NOT_FOUND`, başarıda mevcut `toMessage` şekli. Service spec ile chat mesajı, thread cevabı (`parentId` dolu), unknown id ve gizli oda senaryolarını doğrula.
- [x] 1.2 `GET messages/:id` controller + `bruno/messages/get.bru`. Auth’suz 401 olduğunu Bruno veya e2e beklentisiyle doğrula. `findThreadRoot` kullanılmayacak; panel client’ına `messagesApi.get` ekle ve `pnpm --filter @abinest/api test` ile get spec’lerin geçtiğini doğrula.

## 2. Panel rota ve aktif oda

- [x] 2.1 `/rooms/:roomId/messages/:messageId` redirect’ini kaldır; `name: "room-message"` aynı `RoomView`. `routeActiveRoomId` hem `rooms` hem `room-message` için `params.roomId` dönsün. `AppLayout` `RouterView` key yalnız `roomId` olsun. Login `redirect=fullPath` ile permalink’e döndüğünü ve dizin satırının hâlâ `rooms` açtığını doğrula.
- [x] 2.2 `RoomView` `messageId` varsa `messagesApi.get` yapsın; `roomId` uyuşmazsa kanonik path’e `replace`; `MESSAGE_NOT_FOUND` / `ROOM_NOT_FOUND` sayfada `errors.*`, composer yok. Kind’e göre `MessageStream` veya `ThreadList`’e `focusMessageId` geç. `pnpm --filter @abinest/panel typecheck` geçsin.

## 3. Sohbet around penceresi

- [x] 3.1 `queryKeys.messages.detail`, `older`, `newer` ekle. Odakta `MessageStream` target + `createdAt:desc` older + `createdAt:asc` newer (limit 20) yüklensin; `/rooms/:roomId` eski newest-page stream’i korusun. Walk-from-newest olmadığını (ilk boyada hedefle uç arasındaki tüm sayfaların yüklenmediğini) doğrula.
- [x] 3.2 Üst older / alt newer load more, `data-message-id`, focus class + `scrollIntoView`, `pinToBottom` yalnız newer bitişik + live dibinde. `useRealtimeRooms` odak + `newer.hasMore` iken `message.created`’i `live` şeridine yazsın, around cache’e prepend etmesin; bitişikte newer/stream’e eklesin. Reconnect `rooms.messages` invalidate around key’leri silmesin. Mark-read görünen max sequence (live dahil) kullansın. Eski sohbet permalink’inde live’ın newer kontrolünün altında durduğunu doğrula.

## 4. Thread odak ve kopyala

- [x] 4.1 `ThreadList` / `ThreadCard` `focusMessageId`: kök değilse `parentId` ile kökü göster (yoksa GET ile yerleştir), cevapsa `showAll` + replies sayfala, kaydır ve ayırt et. `findThreadRoot` çağrılmasın. Default son 3’te olmayan cevap permalink’inde satırın göründüğünü doğrula.
- [x] 4.2 Onaylı sohbet / kök / cevap zaman etiketi `room-message` `RouterLink` olsun; tık clipboard’a origin+path yazsın, path’i güncellesin, `useMessage().success` kopya i18n göstersin (`en`/`tr`). Outbox satırında link olmasın. Clipboard reddinde `errors.unknown`. Join link kopyası bozulmasın.

## 5. Zil ve doğrulama

- [x] 5.1 `NotificationBell`: `message.mentioned` + dolu `roomId`/`messageId` satır tıkı popover’ı kapatsın, `markRead` yapsın, permalink’e gitsin. Mark fail olsa da gezinsin; hata destinasyonda. Göz `@click.stop`, rota değişmesin. `project.member_joined` gezdirmesin. Mention tıkının Unread’den düşürdüğünü doğrula.
- [x] 5.2 `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/panel typecheck` ve ilgili lint/test scriptlerinin geçtiğini doğrula. Elle: sohbet around + live şerit, thread kök/cevap odak, zaman kopyası, mention zil, yanlış oda `replace`, 404 kodları, `/rooms/:roomId` ilk boyasının hâlâ en yeni sayfa olduğunu.
