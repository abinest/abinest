# Tasks

## 1. Kutu

- [x] 1.1 `apps/panel/src/stores/outbox.store.ts` ekle. Kayıt `clientId`, `roomId`, `kind` (`chat` | `thread` | `reply`), `threadId`, `title`, `body`, gönderim anındaki yazar, `enqueuedAt`, `status` (`queued` | `sending` | `failed`) ve `errorCode` taşısın. `enqueue` üç türü de dizinin sonuna `queued` koysun; oturum kullanıcısı yoksa koymasın. Pompa bir odada tek `sending` tutsun, ilk `queued` kaydı türüne göre `messagesApi.createChat`, `createThread` veya `createReply` ile göndersin. Boş thread gövdesi istekte olmasın. Hata kaydı yerinde `failed` yapsın, `normalizeError` kodunu yazsın ve aynı odadaki sonraki `queued` kayda geçsin. `retry` kaydı oynatmadan `queued` yapsın. İstek başındaki kullanıcı id'si cevap anında durmuyorsa önbelleğe ve `acknowledgedIds` üzerine yazılmasın, `failed` de konmasın. Kullanıcı id'si bir id'den `null` veya başka id'ye geçince `items` ve `acknowledgedIds` silinsin; ilk `null` → id geçişi silmesin. Store'da bu pompanın, kullanıcı korumasının ve temizliğin durduğunu doğrula.
- [x] 1.2 Mesaj önbelleği için paylaşılan bir yardımcı ekle. Aynı id varsa sayfayı değiştirmesin. Sayfa yoksa veya boşsa `pageParams: [undefined]` ve tek sayfa `{ data: [message], nextCursor: null, hasMore: false }` kursun. Sayfa varsa kaydı ilk sayfanın başına eklesin. Store başarısı ve eşleşen canlı olay bu yardımcıyı kullansın. Onaylanmamış kayıt `queryKeys.rooms.messages` veya `queryKeys.messages.replies` içine yazılmasın. Sohbet ve thread kökü `rooms.messages(roomId)`, yanıt `messages.replies(threadId)` kullansın. Yardımcının boş sayfayı kurduğunu ve aynı id'yi ikinci kez eklemediğini doğrula.

## 2. Belirteç

- [x] 2.1 `en.ts` ve `tr.ts` içine yükleme, başarı, hata ve yeniden gönder için erişilebilir adlar ekle. İki dosyada da dört anahtarın durduğunu doğrula.
- [x] 2.2 `MessageDeliveryMark.vue` saatin yanında yükleme, başarı veya hata bassın. Hata, `errors.<code>` metnini ve yeniden gönder kontrolünü göstersin. Vazgeç kontrolü olmasın. Üç işaretin ve yeniden gönderin erişilebilir adları aktif dilden gelsin. Bileşende bu üç halin durduğunu doğrula.
- [x] 2.3 `.cursor/rules/panel.mdc` içinde sohbet, thread kökü ve thread yanıtını meşgul kontrol, formdaki yazma hatası ve `useMessage().success` dışında bırak. Belirteç satırda kalsın. Bildirim okundu istisnasının yanında bu üç yazmanın durduğunu doğrula.

## 3. Composer

- [x] 3.1 `MessageComposer.vue` `busy` ve yazma `error` prop'larını bıraksın. Gönder düğmesi istek yüzünden `loading` veya `disabled` olmasın. Geçerli gövde gönderilince alan bir kez temizlensin. Boş ve 4000 karakteri aşan gövde alanda doğrulansın ve yukarı çıkmasın. `disabled` iken alan ve düğme kapalı kalsın. Composer'da `busy` ve `error` kalmadığını doğrula.
- [x] 3.2 `ThreadComposer.vue` aynı şekilde `busy` ve yazma `error` bıraksın. Geçerli başlık gönderilince başlık ve gövde bir kez temizlensin. Boş başlık gitmesin. Boş gövde istek nesnesine girmesin. Composer'da ikinci bir temizliğin ve meşgul düğmenin kalmadığını doğrula.

## 4. Akışlar

- [x] 4.1 `MessageStream.vue` sohbet gövdesini kutuya bıraksın. `useMutation`, başarıda `body` temizliği, `writeError` ve `useMessage().success` kalksın. Oda mesajları yüklenmeden composer `disabled` kalsın. Kayıtlar sunucu satırlarının altında, dizi sırasında, birleşik avatar grubuyla basılsın. `acknowledgedIds` içindeki satırda başarı işareti olsun. `highestSequence` yalnız önbellekteki `sequence` değerlerini görsün. Akışta mutation ve ikinci temizliğin kalmadığını doğrula.
- [x] 4.2 `ThreadList.vue` thread taslağını kutuya bıraksın. Form gönderilince kapansın, başarıda değil. `useMutation`, başarıdaki alan temizliği ve `rooms.threadPosted` kalksın. Bekleyen kökler dizinin ters sırasında, onaylı threadlerin üstünde kart olarak dursun. Listede mutation ve toast çağrısının kalmadığını doğrula.
- [x] 4.3 `ThreadCard.vue` yanıt gövdesini kutuya bıraksın. `useMutation`, başarıda `body` temizliği ve `writeError` kalksın. Bekleyen yanıt, thread yalnız son üçünü gösterse de görünen yanıtların altında dursun ve avatar taşısın. Kartta mutation ve composer yazma hatasının kalmadığını doğrula.

## 5. Canlı olay

- [x] 5.1 `matchesInFlight` store yanında saf dursun. `useRealtimeRooms` önbelleği yazdıktan sonra bunu çağırıp eşleşen `sending` kaydı silsin ve sunucu id'sini `acknowledgedIds` içine alsın. Eşleşme: aynı oda, yazar oturum kullanıcısı, aynı gövde; yanıtta aynı `threadId`; thread kökünde boş `threadId` ve aynı başlık; sohbette boş `threadId` ve boş başlık. Başka yazarın olayı kaydı bırakır. Bu üç kolun fonksiyonda durduğunu doğrula.

## 6. Doğrulama

- [ ] 6.1 `pnpm --filter @abinest/panel typecheck` geçsin. `apps/api`, `packages/contracts`, `prisma/` ve `bruno/` bu değişiklikte durmasın. Tarayıcıda şunları doğrula: sohbette gönderince satır hemen altta yükleniyor görünür, alan boşalır ve yeni yazılan taslak başarıda durur; ikinci gönderim birincinin sırasında bekler; hata satırda çevrilmiş kod ve yeniden gönder gösterir, composer'da yazma hatası yoktur; yeniden gönder aynı satırı yüklemeye alır; thread formu gönderilince kapanır ve kart listenin üstünde belirir; yanıt, son üç yanıtın altında belirir; oda değiştirip dönünce yoldaki veya hatalı satır durur; yenileme hatalı satırı tutar ve başarı işaretini düşürür; çıkış hatalı satırı da siler; başarı onayı çıkmaz.
