# Tasks

## 1. Sözleşme

- [x] 1.1 `packages/contracts/src/notification/notification.schema.ts` içinde `unread` filtresinin yorumunu güncelle: `true` yalnız `readAt` boş, `false` yalnız `readAt` dolu, parametre yoksa ikisi. Yeni alan ekleme. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.

## 2. API

- [x] 2.1 `listForUser` filtresini üçe ayır: `unread === true` ise `readAt: null`, `unread === false` ise `readAt: { not: null }`, alan yoksa `readAt` koşulu yok. Sort boşsa `createdAt desc` kalsın. `apps/api/src/notification/notification.service.spec.ts` ekle; Prisma ve kuyruğu mockla. Üç `where` dalını, çağıranın `userId` koşulunu ve boş sort'ta `createdAt desc` sırasını doğrula. Aynı dosyada `markRead` için şunu doğrula: boş `readAt` yazılır, dolu `readAt` değişmez, başka kullanıcının id'si `NOTIFICATION_NOT_FOUND` fırlatır ve `update` çağrılmaz. `pnpm --filter @abinest/api test -- notification.service.spec.ts` geçtiğini doğrula.
- [x] 2.2 `ProjectNotifier.memberJoined` `data` alanına `projectName` ve `joinedUserEmail` eklesin. `projectSlug`, `joinedUserId`, İngilizce `title` ve `body` kalsın. `project-notifier.spec.ts` bu dört alanı ve mevcut başlık gövdesini beklesin. `pnpm --filter @abinest/api test -- project-notifier.spec.ts` geçtiğini doğrula.
- [x] 2.3 `bruno/notifications/list-read.bru` ekle: `GET` `{{baseUrl}}/notifications`, `filter[unread]=false`, bearer `{{accessToken}}`, 200 ve sayfa zarfı (`data`, `nextCursor`, `hasMore`). `list.bru` parametresiz isteğin tümünü döndürdüğünü söylesin. İki dosyada da `{{baseUrl}}` ve `{{accessToken}}` kullanıldığını doğrula.

## 3. Panel

- [x] 3.1 `apps/panel/src/api/notifications.api.ts` ekle. `list` `limit`, `cursor` ve `unread: boolean` alsın; `filter[unread]` olarak `true` veya `false` göndersin; yanıtı `notificationListPageSchema` ile doğrulasın. `markRead` `PATCH /notifications/:id/read` yapsın ve `notificationSchema` ile doğrulasın. `queryKeys.notifications.unread` ve `queryKeys.notifications.read` ekle. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 3.2 `en.ts` ve `tr.ts` içine sekme, boş Unread, boş Read, daha fazla, göz erişilebilir adı, bekleyen metin ve `notifications.memberJoined` cümlesini ekle. İngilizce cümle e-posta ve proje adını, Türkçe cümle aynı iki değeri Türkçe cümle içinde taşısın. İki dosyada da bu anahtarların durduğunu doğrula.
- [x] 3.3 `NotificationBell.vue` ekle ve `AppTopbar` içinde tema ile kullanıcı menüsü arasına koy. `NPopover` içinde Unread ve Read sekmeleri, sayfa boyu 10, `useInfiniteQuery` olsun. Açılışta okunmamış sorgusu yerleşince ilk sayfa doluysa Unread, boşsa Read seçilsin; açıkken son okunmamış işaretlenince Unread'de kalınsın. `More` yalnız `hasMore` iken açık sekmenin sonraki sayfasını eklesin. Göz yalnız okunmamış satırda olsun, bitene kadar meşgul olsun, başarıda iki sorguyu geçersiz kılsın ve `useMessage().success` çağırmasın. Hata popover içinde `NText` ve `messageFor` olsun. `project.member_joined` ve dolu `projectName` ile `joinedUserEmail` varsa `memberJoined` basılsın, yoksa `title` basılsın; `body` basılmasın. Rozet ilk okunmamış sayfanın uzunluğu, `hasMore` ise `10+`, sıfırsa yok olsun. Okunmamış sorgu 60 saniyede bir yenilensin; popover açılınca iki sorgu da yenilensin. Liste `404` dönerse boş sayfa dönsün. Bildirim rotası ekleme. `pnpm --filter @abinest/panel typecheck` geçtiğini ve `NotificationBell.vue` içinde `useMessage` başarı çağrısı olmadığını doğrula.
- [x] 3.4 `.cursor/rules/panel.mdc` UI bölümüne şunu ekle: bildirimi okundu işaretlemek `useMessage().success` basmaz; göz meşgul kalır, hata popover akışında `NText` olur. Dosyada bu cümlenin durduğunu doğrula.

## 4. Doğrulama

- [ ] 4.1 `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/contracts typecheck` ve `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [ ] 4.2 Bildirim açıkken kabukta zili tarayıcıda dene: okunmamış varsa Unread açılır, göz satırı Unread'den düşürür ve son satırda sekme boş Unread'de kalır, Read satırında göz yoktur, `More` sonraki sayfayı ekler, Türkçe arayüzde katılım cümlesi Türkçedir. Bildirim kapalıyken aynı zil hata yerine boş sekme gösterir.

## 5. Modül sınırı

- [x] 5.1 `NotificationModule` `AppModule` içinde her zaman yüklensin. `NOTIFICATION_ENABLED` kapalıyken BullMQ, worker ve kanal adaptörleri register edilmesin. `NotificationService` kurulumda disabled loglasın. `notify` `null` dönsün ve satır yazmasın. `listForUser` boş sayfa dönsün. `markRead` `NOTIFICATION_NOT_FOUND` fırlatsın. `markAllRead` `{ updated: 0 }` dönsün. Bu üç dal `notification.service.spec.ts` içinde doğrulansın.
- [x] 5.2 `DisabledJoinNotifier`, `join-notifier.ts` ve `NotificationJoinNotifier` kalksın. `ProjectNotifier` proje bildirimlerini yazsın ve `ProjectsModule` bunu doğrudan sağlasın. `ProjectsService` `memberJoined` çağırsın.
