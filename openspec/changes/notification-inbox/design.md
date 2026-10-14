# Design

## Context

`Notification.readAt` okundu halidir. `GET /notifications` imleçli sayfa döner; `filter[unread]=true` `readAt` boş satırları seçer. `false` şemada boolean olur ama servis bunu yok sayar ve tümünü döner. `PATCH /notifications/:id/read` tek satırı işaretler; ikinci çağrı aynı `readAt` ile 200 döner. `NotificationModule` her zaman yüklenir. `NOTIFICATION_ENABLED` kapalıyken servis iş yapmaz ve disabled loglar; liste boş sayfa döner. BullMQ ve Redis yalnız bayrak açıkken bağlanır. Katılım bildiriminin `data` alanı bugün `projectSlug` ve `joinedUserId` taşır; `title` ve `body` İngilizcedir. Panel bildirim çağırmaz. Üst çubuk dil, tema ve kullanıcı menüsüdür. Sorgu istemcisi 30 saniye bayatlar ve pencere odağında yenilemez. Bkz. proposal.md ve `specs/notification-inbox/spec.md`.

## Goals / Non-Goals

**Goals:**

- Unread ve Read ayrı sorgular olsun. `filter[unread]=false` yalnız okunmuşları seçsin.
- Zil, sekme seçimi ve göz mevcut liste ve tekil okundu uçlarını kullansın.
- `project.member_joined` cümlesi `data` içindeki ad ve e-postadan aktif dilde kurulsun.

**Non-Goals:**

- Bildirim rotası, satıra tıklayınca gezinme, tümünü okundu, okunmadıya çevirme, WebSocket, gövde metni.
- Yeni kolon veya migration.

## Decisions

### Okunmuş filtresi

`listForUser` üç dal kullanır. `unread === true` ise `readAt: null`. `unread === false` ise `readAt: { not: null }`. Alan yoksa `readAt` koşulu yoktur. Sıra eskisi gibi, sort boşsa `createdAt desc`. Şema yeni alan açmaz; `notificationListFilterSchema` yorumu `false` değerini okunmuş olarak yazar.

Alternatif: `filter[read]=true`. Aynı ayrımı ikinci bir parametreyle tekrarlar. `false` zaten parse ediliyor.

### İki sonsuz sorgu

`notifications.api.ts` `limit`, `cursor` ve `unread: boolean` alır. İstek `filter[unread]` olarak gider; yanıt `notificationListPageSchema` ile doğrulanır. `queryKeys.notifications.unread` ve `queryKeys.notifications.read` ayrı imleç tutar. Sayfa boyu 10'dur. `More notifications` açık sekmede `fetchNextPage` çağırır. `hasMore` yoksa kontrol render edilmez.

Rozet, okunmamış sorgunun ilk sayfasından gelir. İlk sayfa `hasMore` ise değer `10+`, değilse o sayfanın uzunluğudur. Uzunluk 0 ise rozet yoktur.

### Sekme bir kez seçilir

`NotificationBell` `AppTopbar` içinde, tema ile kullanıcı menüsü arasındadır. `NPopover` açılır. İçinde iki `NTabs`. Popover kapalıdan açığa geçince, okunmamış sorgusu yerleştikten sonra seçim yapılır: ilk sayfa boş değilse `unread`, boşsa `read`. Açıkken son satır okundu olunca seçim değişmez; Unread boş metni kalır. Kullanıcı sekmeyi elle değiştirebilir. Bir sonraki açılış seçimi yeniden kurar.

Yükleme bitene kadar sekme metni yerine bekleyen metin durur. Önbellek varsa seçim hemen önbelleğe bakar, açılış yine de listeyi yeniden ister.

### Göz

Göz yalnız `readAt` boş satırdadır. Lucide `Eye`. `PATCH` bitene kadar o kontrol `:loading` olur. Başarıda iki sorgu geçersiz kılınır; `useMessage().success` çağrılmaz. Hata, popover içinde `NText` ve `messageFor` olur. Başka kullanıcının id'si `NOTIFICATION_NOT_FOUND` metnini basar, satır yerinde kalır.

Alternatif: satırı yerelde düşürüp Read önbelleğine eklemek. Geçersiz kılma aynı sonucu verir ve imleci elle kaydırmaz.

### Cümle

`ProjectNotifier.memberJoined` `data` içine `projectName` ve `joinedUserEmail` ekler. `projectSlug` ve `joinedUserId` kalır. `title` ve `body` İngilizce kalır. Panel satırda `type === "project.member_joined"` ve iki alan da boş olmayan string ise `t('notifications.memberJoined', { email, project })` basar. Aksi halde `title` basar. `body` basılmaz. `createdAt` kısa yerel tarih olarak ikinci satırda durur.

### Kapalı servis

`NotificationModule` `AppModule` içinde her zaman durur. `NOTIFICATION_ENABLED` kapalıyken BullMQ, worker ve kanal adaptörleri register edilmez; Redis gerekmez. `NotificationService` kurulumda `Notifications are disabled` loglar. `notify` `null` döner ve satır yazmaz. `listForUser` `{ data: [], nextCursor: null, hasMore: false }` döner. `markRead` `NOTIFICATION_NOT_FOUND` fırlatır. `markAllRead` `{ updated: 0 }` döner. `ProjectsModule` `ProjectNotifier`'ı doğrudan sağlar. `JOIN_NOTIFIER` ve `DisabledJoinNotifier` yoktur.

Liste `404` dönerse panel sorgu fonksiyonu yine boş sayfa döner. Global filtre bu yanıtı `NOT_FOUND` problem koduyla verir. Popover boş metin gösterir, rozet yoktur. Başka bir status domain koduyla gelirse fonksiyon fırlatır; popover `errors.<code>` basar.

Okunmamış sorgu, kabuk açıkken 60 saniyede bir yenilenir. Popover açılınca iki sorgu da yenilenir. Genel istemcinin pencere odağı ayarı değişmez.

### Panel kuralı

`.cursor/rules/panel.mdc` başarı cümlesine bir istisna eklenir: bildirimi okundu işaretlemek `useMessage().success` basmaz. Göz meşgul kalır. Hata popover akışında `NText` olur.

## Risks / Trade-offs

- [`filter[unread]=false` bugün tümünü döndürür] → Yorum ve Bruno örneği yeni anlamı yazar. Parametresiz liste tümünü döndürmeye devam eder. Panel, API ile aynı sürümde `false` göndermelidir.
- [Eski katılım satırında ad ve e-posta yoktur] → Satır kayıtlı `title` gösterir.
- [Bildirim kapalıyken liste boş sayfa döner] → Zil hata basmaz. Eski satırlar bayrak kapalıyken okunmaz.
- [Başarı onayı kuralı gözü de kapsardı] → `panel-feedback` delta'sı ve panel kuralı bu yazmayı dışarıda bırakır.

## Migration Plan

Şema değişmez. API filtresi ve panel aynı teslimde gider. Geri alma, bu değişikliğin diff'ini geri almaktır. Eski satırlar `title` ile okunur.
