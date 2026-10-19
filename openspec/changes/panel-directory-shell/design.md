# Design

## Context

Kimliği doğrulanmış kabuk `AppLayout.vue` içindedir: 240 px `AppSidebar`, 56 px `AppTopbar`, gövde `RouterView`. 1024 px altında sidebar `NDrawer` olur. Dizin ve mesaj uçları API'de hazırdır (`GET /directory`, `GET /rooms/:id`, `GET/POST /rooms/:id/messages`, `GET /messages/:id/replies`). Panel bu uçları çağırmaz. `PageTitle` her view'ın kendi gövdesindedir; bazıları `#leading` slotu taşır. Yazma geri bildirimi `panel-feedback` kuralıdır. Bkz. proposal.md ve `specs/panel-directory-shell/spec.md`.

## Goals / Non-Goals

**Goals:**

- Sol sütun dizin ağacı ve mevcut uygulama bağlantıları olsun.
- Sağ taraf tek çerçeve olsun; başlık şeridi view gövdesinden ayrılsın.
- Oda türü `GET /rooms/:id` cevabından seçilsin. Akış sayfaları ters çevrilerek en yeni mesaj altta dursun.

**Non-Goals:**

- Arama kutusuna davranış bağlamak. Ayrı bir süzgeç composable'ı yok.
- `lastReadAt` yazmak, okunmamış işareti, mesaj gövdesi araması, WebSocket.
- API, Prisma veya `@app/contracts` değiştirmek.

## Decisions

### Kabuk dosyaları

`AppSidebar.vue` kalkar. Yerine:

- `components/layout/AppDirectory.vue` — sütunu dizer: ağaç, altında `AppNav`.
- `components/layout/DirectoryTree.vue` — proje / workspace dalı ve oda satırları. Proje ve workspace seçimi yalnızca `expanded` durumunu değiştirir. Oda seçimi `rooms` rotasına gider.
- `components/layout/AppNav.vue` — Dashboard `/`, Projeler `/projects`, Zaman `/time`, admin ise Kullanıcılar `/users`. Bugünkü rol koşulu burada kalır.
- `components/layout/DirectorySearch.vue` — üst çubukta `NInput`. `v-model` yerel bir ref'tir; izlenmez, istek atmaz.
- `components/layout/ContentFrame.vue` — başlık şeridi ve kaydırılan gövde. Gövde `RouterView`.

`AppLayout.vue` geniş ekranda sider olarak `AppDirectory`, dar ekranda aynı bileşeni drawer'a koyar. Kırılım bugünkü `(min-width: 1024px)` kalır. `AppTopbar.vue` ortaya `DirectorySearch` alır; dil, tema, zil ve kullanıcı menüsü sağda durur.

Alternatif: ağacı ve uygulama menüsünü tek dosyada tutmak. İki iş birbirine karışır. Alternatif: aramayı dizine bağlamak. Bu dilimde kutu bilinçli olarak boştur.

### Dizin verisi

`api/rooms.api.ts` `GET /directory` ve `GET /rooms/:id` çağırır, cevapları `directorySchema` ve `roomSchema` ile doğrular. `useDirectoryQuery` TanStack Query kullanır. Anahtar `queryKeys.directory`. `hiddenAt` dolu özel ve grup odaları ağaca girmeden elenir. Özel oda etiketi `otherUser.name`, yoksa `otherUser.email`. Grup ve workspace odaları `name` kullanır. Boş workspace satırı durur.

Hata `useErrorMessage` ile sütunda `NText` olur. Beklerken sütunda mevcut yükleme metni durur.

### Sayfa yerleşimi

`AppLayout` içerik tarafında `NLayoutContent` ve `RouterView` tutar. Her rota kendi `PageTitle` bileşenini basar; leading linkler o sayfanın içindedir. Paylaşılan çerçeve ve `Teleport` yoktur.

Alternatif: başlığı route meta'ya koymak. Proje adı ve karşılama metni statik meta ile gelmez.

### Dizin oluşturma

Proje `membershipRole` değeri `ADMIN` ise proje satırında çalışma alanı, workspace satırında oda oluşturan ayrı bir `+` vardır. Satırın kendisi hâlâ yalnız dalı açar. İstekler `POST /projects/:slug/workspaces` ve `POST /projects/:slug/workspaces/:workspaceSlug/rooms`. Oda türü sözleşmede `ANNOUNCEMENT` veya `CHAT` kalır; panel `ANNOUNCEMENT` etiketini thread olarak gösterir. Başarı `queryKeys.directory` sorgusunu yeniler.

### Oda ekranları

Rotalar `AppLayout` altında:

- `rooms` → `/rooms/:roomId` → `views/rooms/RoomView.vue`. Kabuk bu rota için ayrı bir yükseklik seçmez.
- `/rooms/:roomId/messages/:messageId` oda rotasına döner. Ayrı thread ekranı yoktur.

`RoomView` odayı `GET /rooms/:id` ile okur. `CHAT`, `PRIVATE`, `GROUP` için `MessageStream` kendi kutusunu içerik alanının altına kadar uzatır, composer o kutunun altında kalır, girdi ile gönder düğmesi aynı satırda dikey hizalanır. `ANNOUNCEMENT` için `ThreadList`. Sayfa başlığı: özel odada karşıdaki kişi, diğerlerinde oda adı. Panel bu odayı thread diye adlandırır; sözleşme türü `ANNOUNCEMENT` kalır. Thread formu kapalı başlar; "Post in channel" onu açar. Her thread kendi kartındadır. Yanıtlar kartta kompakt durur, genişletilince tam gövde ve yanıt formu çıkar. Kart seçimi rota değiştirmez.

`api/messages.api.ts` liste, oluşturma ve cevap listesini çağırır. Akış ve thread kökü `useInfiniteQuery` ile imleç sayfalar. Akış isteği `sort=createdAt:desc` kullanır (API varsayılanı da budur). Her sayfa ekranda ters çevrilir; sonraki imleç daha eski sayfayı getirir ve üste eklenir. Böylece ilk ekran en yeni sayfadır, okuma yukarıdan aşağı eskiden yeniye gider. Thread kökleri aynı azalan sırada, ters çevrilmeden, altta daha eskiler olacak şekilde durur. Cevaplar `GET /messages/:id/replies` varsayılan artan sırasını kullanır; sonraki sayfa alta eklenir.

`MessageComposer` yalnız gövde alır (`createChatMessageSchema` / `createAnnouncementReplySchema`). `ThreadComposer` başlık ve isteğe bağlı gövde alır (`createAnnouncementRootSchema`) ve thread listesinin üstünde durur. Boş gönderim Zod'da kalır, istek gitmez.

Başarılı yazma dönen mesajı ilgili sorguya ekler ve `useMessage().success` basar. Anahtarlar: `rooms.sent`, `rooms.threadPosted`, `rooms.replied`. Hata, o ekranın akışında `NText` ve `errors.<code>` olur. `en` ve `tr` içine `errors.ROOM_NOT_FOUND` ve `errors.MESSAGE_NOT_FOUND` eklenir.

`ROOM_NOT_FOUND` oda sorgusu hata verince sayfada gösterilir, composer basılmaz. Thread sorgusu `MESSAGE_NOT_FOUND` verince aynı kalıp geçerlidir.

### Mevcut sayfalar

Dashboard, proje listesi, proje oluşturma, proje detayı, üyeler, zaman, kullanıcı listesi ve kullanıcı detayı kendi `PageTitle` bileşenini basar. Gövdeleri ve rotaları değişmez. Zaman haftası, proje formu ve kullanıcı formu bu kabuğun içinde kalır.

## Risks / Trade-offs

- [Azalan sayfayı ters çevirmek, sayfa sınırında sırayı bozabilir] → Her sayfa kendi içinde ters çevrilir, daha eski sayfa olduğu gibi üste eklenir. Yeni mesaj sorguyu baştan çekmez; dönen satır alta eklenir.
- [Başlık route meta ile gelmez] → Her view kendi `PageTitle` bileşenini basar. Auth ve join de `PageTitle` bırakır.
- [Dizin hatası boş ağaç gibi görünür] → Hata metni ağacın yerine basılır.

## Migration Plan

Yalnızca panel sürümü. API ve sözleşme aynı kalır. Geri alma, bu değişikliğin panel diff'ini geri almaktır.
