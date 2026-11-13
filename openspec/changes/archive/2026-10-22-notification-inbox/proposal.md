# Proposal

## Why

Katılım, proje adminine `in_app` bildirim satırı yazıyor. Liste, tekil okundu ve tümünü okundu uçları duruyor; kabuk bu satırları göstermiyor. Admin katılımı ancak veritabanından görür.

## What Changes

- Oturum açık kabuğun üst çubuğunda, tema ile kullanıcı menüsü arasında bir zil durur. Zil, Unread ve Read sekmeli bir dropdown açar. Ayrı bir bildirim sayfası yoktur.
- Açılışta okunmamış varsa Unread aktiftir. Okunmamış yoksa Read aktiftir. İki sekme de başlıkta kalır. Her sekme en fazla 10 kayıt gösterir, en yeni üsttedir. `More notifications` yalnız açık sekmenin sonraki sayfasını yükler.
- Unread satırının sağındaki göz, o satırı okundu yapar. Read satırında göz yoktur. Son okunmamış da işaretlenince dropdown Unread sekmesinde boş kalır; Read sekmesine geçmez.
- **BREAKING** `filter[unread]=false` yalnız `readAt` dolu satırları döner. Bugün bu değer filtreyi kapatıp tümünü döndürür. Parametre yoksa liste tümünü, `true` ise yalnız okunmamışları döndürmeye devam eder.
- `project.member_joined` kaydının `data` alanına proje adı ve katılan e-posta eklenir. Panel bu iki alan doluysa cümleyi aktif dilde kurar. Alanlar yoksa kayıtlı `title` gösterilir. Kayıtlı İngilizce `title` ve `body` yazılmaya devam eder.
- Bildirimi okundu işaretlemek kısa ömürlü başarı onayı basmaz. Satırın Unread listesinden çıkması onaydır. Hata, dropdown akışında çevrilmiş kod olarak kalır.

## Capabilities

### New Capabilities

- `notification-inbox`: Oturum sahibinin kendi bildirimlerini zilde, okunmamış ve okunmuş sekmelerinde görmesi; göz ile tek satırı okundu yapması; listenin `filter[unread]` ile bu iki kümeyi ayırması.

### Modified Capabilities

- `panel-feedback`: Bildirimi okundu işaretlemenin başarısı kısa ömürlü onay basmaz. Göz meşgul hali ve dropdown içindeki hata metni durur.

## Impact

- `@abinest/contracts`: `notificationListFilterSchema` içinde `unread: false` yalnız okunmuş demektir. Yeni alan yoktur.
- `apps/api`: `listForUser` filtresi, katılım bildiriminin `data` alanına `projectName` ve `joinedUserEmail`, bu davranışın birim testi, `bruno/notifications/list.bru`. Yeni tablo veya migration yoktur. `readAt` okundu halidir.
- `apps/panel`: zil, iki sekme, sayfa başına 10, göz, `en` / `tr` kabuk metinleri. Yazma hatası dropdown içinde kalır. Başarı onayı bu yazmada basılmaz; `.cursor/rules/panel.mdc` aynı istisnayı söyler.
- `project-membership`, `weekly-time-entry`, `admin-users` ve `runtime-seed` bu davranışı kapsamaz. `project-join-link` satır yazmayı tanımlar; kutu o değişikliğin dışındaydı.
