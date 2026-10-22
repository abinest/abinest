# Tasks

## 1. İstemci ve metinler

- [x] 1.1 `apps/panel/src/api/rooms.api.ts` içinde `GET /directory` ve `GET /rooms/:id` ekle; cevapları `directorySchema` ve `roomSchema` ile doğrula. `apps/panel/src/api/messages.api.ts` içinde oda mesaj listesi, mesaj oluşturma ve `GET /messages/:id/replies` ekle. `query-keys.ts` içine `directory`, oda detayı, oda mesajları ve cevap anahtarlarını ekle. Üç dosyada bu uçların ve anahtarların durduğunu doğrula.
- [x] 1.2 `en.ts` ve `tr.ts` içine dizin, oda ve yazma başarı anahtarlarını ekle (`rooms.sent`, `rooms.threadPosted`, `rooms.replied` dahil). İki dosyaya `errors.ROOM_NOT_FOUND` ve `errors.MESSAGE_NOT_FOUND` ekle. İki dosyada da bu anahtarların durduğunu doğrula.

## 2. Kabuk

- [x] 2.1 `AppLayout` içerik tarafında `NLayoutContent` ve `RouterView` tutsun. Paylaşılan çerçeve ve `Teleport` olmasın.
- [x] 2.2 `DirectorySearch.vue` üst çubukta bir `NInput` olsun. Metin yerel kalsın; izleyici, rota veya istek olmasın. `AppNav.vue` Dashboard, Projeler ve Zaman'ı herkese, Kullanıcılar'ı yalnız platform `ADMIN` rolüne göstersin ve bugünkü rotalara gitsin. Arama kutusunda istek olmadığını ve Kullanıcılar koşulunun durduğunu doğrula.
- [x] 2.3 `useDirectoryQuery`, `DirectoryTree.vue` ve `AppDirectory.vue` ekle. Ağaç `GET /directory` kullansın. `hiddenAt` dolu özel ve grup odaları düşsün. Özel oda etiketi karşıdaki kişinin adı, yoksa e-postası olsun. Boş workspace görünsün. Proje ve workspace satırı yalnız dalı açıp kapatsın. Oda satırı `/rooms/:roomId` açsın. Hata sütunda çevrilmiş kod olarak dursun, boş ağaç gibi görünmesin. Bu elamanın ve satır davranışının kodda durduğunu doğrula.
- [x] 2.4 `AppLayout.vue` geniş ekranda `AppDirectory` kullansın, 1024 px altında aynı bileşeni sol çekmeceye alsın ve oda veya var olan bir hedef seçilince çekmeceyi kapatsın. `AppTopbar.vue` ortaya `DirectorySearch` alsın; dil, tema, zil ve kullanıcı menüsü kalsın. `AppSidebar.vue` kalksın. Kabukta sidebar kalmadığını ve kırılımın durduğunu doğrula.
- [x] 2.5 Proje `ADMIN` satırında çalışma alanı, workspace satırında oda oluşturan `+` olsun. `MEMBER` görmesin. Satır tıklaması dalı açıp kapatsın. Başarı dizini yenilesin.

## 3. Mevcut sayfalar

- [x] 3.1 Kabuk içindeki dashboard, proje listesi, proje oluşturma, proje detayı, üyeler, zaman, kullanıcı listesi ve kullanıcı detayı kendi `PageTitle` bileşenini bassın. Leading linkler o sayfada kalsın. Rotalar aynı kalsın. Giriş, kayıt ve katılım `PageTitle` bıraksın.

## 4. Oda ekranları

- [x] 4.1 `router/index.ts` içine `rooms` (`/rooms/:roomId`) ekle. Kimliği doğrulanmış kabuğun altında olsun. `/rooms/:roomId/messages/:messageId` oda rotasına dönsün. Kabuk rota ile yükseklik seçmesin.
- [x] 4.2 `RoomView.vue` odayı `GET /rooms/:id` ile okusun. `CHAT`, `PRIVATE` ve `GROUP` için `MessageStream.vue` ve alttaki `MessageComposer.vue` bassın. Sayfa başlığı özel odada karşıdaki kişi, diğerlerinde oda adı olsun. Aynı kişinin ardışık mesajları tek avatar altında gruplansın ve her mesajda zaman etiketi olsun. Akış `sort=createdAt:desc` sayfalarını ters çevirip en yeni mesajı altta göstersin; sonraki imleç daha eski sayfayı üste eklesin. Composer yalnız gövde alsın, boş gövde gitmesin. Başarıda dönen mesaj alta eklensin ve `rooms.sent` gösterilsin. Hata akışta `NText` olsun. `ROOM_NOT_FOUND` sayfada görünsün ve composer basılmasın. Bu sıranın ve hata kolunun kodda durduğunu doğrula.
- [x] 4.3 `ThreadList.vue` threadleri en yeni üstte, birbirinden ayrı kartlarda göstersin. Post formu kapalı gelsin; açan kontrol `rooms.postInChannel` olsun ve açık hali sağ üstten kapanan bir kart olsun. Boş başlık gitmesin. Başarıda yeni thread listede görünsün, form kapansın ve `rooms.threadPosted` gösterilsin. Kart seçimi rota değiştirmesin. Sahip ve zaman kartın üstünde, işlevsiz bir avatarla dursun. Kök ile yanıtlar yatay çizgiyle ayrılsın. En yeni üç yanıt görünsün; her yanıtta avatar ve zaman olsun; "tümünü göster" önceki yanıtları üste açsın. Yatay çizgideki yanıt kontrolü gövde formunu açsın. Başarıda yanıt kartta görünsün ve `rooms.replied` gösterilsin.

## 5. Doğrulama

- [ ] 5.1 `pnpm --filter @app/panel typecheck` geçsin. Tarayıcıda şunları doğrula: arama metni dizini ve rotayı değiştirmez; proje ve workspace satırında açık/kapalı ikon vardır; oda satırı akışı açar ve composer alta yapışıktır; thread kartı detaya gitmez, yanıtlar kartta genişler; dar ekranda çekmece seçimden sonra kapanır; Zaman `/time` açar; `USER` rolü Kullanıcılar'ı görmez; proje admini dizinden çalışma alanı ve oda ekler.
