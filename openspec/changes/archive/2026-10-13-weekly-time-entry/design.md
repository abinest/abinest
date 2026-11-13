# Design

## Context

`Project` ve `Membership` duruyor. Proje uçları slug ile üyeliği okur; satır yoksa `PROJECT_NOT_FOUND` (`404`). Platform `@Roles` bu kapıya karışmaz. Global JWT guard oturumsuz isteği `401` yapar. Sözleşmeler Zod ve `.strict()` gövde kullanır. Panel Naive UI, TanStack Query ve `errors.<ErrorCode>` i18n kullanır. Yazma başarısı `useMessage().success`, hata sayfa akışındaki `NText`. Takvim hesabı dayjs ile yapılır. Bkz. proposal.md ve `specs/weekly-time-entry/spec.md`.

## Goals / Non-Goals

**Goals:**

- Hafta, çağıranın satırları için tek transaction'da değişsin.
- Takvim günü saat dilimiyle kaymasın.
- Üye yanıtı başka üyenin satırını ve e-postasını taşımasın.

**Non-Goals:**

- Yeni hata kodu, üye listesi, sayaç.
- Kaydetmenin başkasının satırını birleştirmesi veya sürüm çakışması döndürmesi.

## Decisions

### Şema

İki tablo. İş kalemi projenin ortak havuzundadır. Süre, kullanıcı + kalem + takvim günü olarak ayrı durur. Hafta bir kolon değildir; sorgudaki gün, o günü içeren Pazar–Cumartesi aralığını seçer. Süresi olmayan gün satır yazılmaz. Süresi silinen kalem havuzda kalır.

`TimesheetEntry`: `id` cuid, `projectId`, `title`, `description` nullable, `createdAt`, `updatedAt`. `@@unique([projectId, title])`. Tablo `timesheet_entries`. Proje silinince `onDelete: Cascade`. Aynı başlık, trim sonrası ve büyük-küçük harf duyarlı olarak bir kez durur. Yeni başlık kalemi oluşturur; var olan başlık seçilir.

`Timesheet`: `id` cuid, `userId`, `timesheetEntryId`, `projectId`, `date` `@db.Date`, `seconds`, `createdAt`, `updatedAt`. `@@unique([userId, timesheetEntryId, date])`, `@@index([projectId, date])`. Tablo `timesheets`. Kullanıcı, kalem veya proje silinince `onDelete: Cascade`. `projectId`, kalemin projesiyle aynıdır.

`date` takvim günüdür. `YYYY-MM-DD` UTC öğle olarak yazılır ve UTC gün parçalarıyla okunur. Hafta Pazar–Cumartesi yedi gündür. Gün enum'u yoktur. Tarih kaydırmaları dayjs `startOf("week")` ile yapılır; hafta pazartesiye sabitlenmez.

Alternatif: başlığı haftaya bağlayan bir üst tablo. Boş satır saklanır, fakat kalem kullanıcıya ve haftaya kapanır; ortak havuz seçilemez.

### Yetki ve değiştirme

`GET` ve `PUT /timesheet?week=YYYY-MM-DD`. Kalem araması `GET /timesheet/projects/:slug/entries`. Tek controller `TimesheetController`. `@Roles` yok. Hafta okuması proje sormaz: çağıranın üye olduğu her projedeki kendi süreleri gelir. Üyeliği olmayan çağıran boş satır alır, `404` almaz. Kayıt satırı proje slug'ı taşır. Slug yoksa veya çağıran o projeye üye değilse `PROJECT_NOT_FOUND` ve yazma olmaz.

`PUT` gövdesi yalnızca çağıranın satırlarıdır. Transaction, çağıranın üyelik satırlarını `FOR UPDATE` kilitler, sonra o kullanıcının o haftanın Pazar–Cumartesi sürelerini, üye olduğu projelerde siler. Her başlık kendi projesinde `TimesheetEntry` üzerinde `upsert` edilir; açıklama gövdede yoksa durur, varsa yazılır. Dakikası olan günler `Timesheet` satırı olur. Başka kullanıcının süresine ve havuzdaki kalemin silinmesine dokunulmaz. Kilit, iki kaydın iç içe geçip her iki gövdenin de kalmasını engeller. İki sekme art arda kaydederse son biten gövde kalır.

Okuma, çağıranın sürelerini proje adına, sonra başlığa göre döner. Süreler satırın üstünde `YYYY-MM-DD` anahtarıyla ve saniye olarak durur. Her satır projenin `slug` ve `name` alanını taşır. Kalem havuzu bu yanıtta yoktur; `GET /timesheet/projects/:slug/entries` ilk listeyi, en az üç karakterlik `q` ile aramayı döner. Başka üyenin süreleri bu görünümde yoktur.

### Sözleşme

`packages/contracts/src/timesheet/`. Yanıt:

- `week`: `YYYY-MM-DD` pazar
- `rows[]`: `id`, `title`, `description` (`string | null`), `project` (`slug`, `name`), opsiyonel `YYYY-MM-DD` anahtarları (saniye)

Kaydetme gövdesi `.strict()`: `rows[]` içinde `project` (slug), `title` (trim, 1–120), opsiyonel `description` (trim, en fazla 500, boşsa `null`) ve o haftanın günleri için saniye. Kullanıcı id, gün adı veya haftanın dışındaki tarih `422` / `VALIDATION_FAILED`. Saniye, pozitif, 900'ün katı ve en fazla 86400. Aynı projede trim sonrası tekrarlayan başlık `422`. Farklı projelerde aynı başlık geçerlidir. Hafta sorgusu gerçek bir `YYYY-MM-DD` değilse `422`. Sorgu haftanın herhangi bir günü olabilir; yanıt o haftanın pazarıdır. Veritabanı saniyeyi tutar. Panel hücreyi saat gösterir, kaydı saniye olarak yollar.

Yeni `ErrorCode` yok.

`PUT` başarısı, aynı çağıran için okumanın döneceği görünümü döner.

### Panel

Rota `/time`, adı `time`, kabukta `requiresAuth`. Kenar menüde her giriş yapmış kullanıcıya zaman maddesi vardır. Izgara proje süzmez. Proje, kayıt ekleme alanındadır ve etiketlidir. `projects/:slug/time` bu adrese yönlenir; slug yalnız ekleme alanını doldurur. Proje seçmek taslağı atmaz.

Hafta, rota sorgusunda `week` olarak durur. Sorgu yoksa izleyicinin yerel takvimindeki pazar `replace` edilir. Önceki hafta, `type="week"` tarih seçici ve sonraki hafta bu sıradadır. Seçilen hafta, seçicinin verdiği pazardır. Tarih hesabı dayjs ile yapılır. Kolon, gün adının yanında ay ve günü gösterir. Izgara Pazar–Cumartesi yedi gündür.

Sunucu hali TanStack Query'dedir (`week`). Taslak bileşen durumudur ve saniyeyi tutar. Satırın altında proje adı durur. Yeni kayıt, seçilen projenin havuzundan seçilir veya yazılır. Seçici açılınca ilk kalem listesi gelmiş olur. Arama en az üç karakterde `time/entries` ucuna gider. Yazılan metin boş değilken ekleme açıktır. Açıklama ızgarada düzenlenmez. Başlık, seçildikten sonra ızgarada yeniden adlandırılmaz. Hücre saat gösterir: adım `0.25`, üst sınır `24`, adım düğmesi yok. Boş hücre `-` olur ve gövdeye gün yazılmaz. `7200` saniye `2`, `5400` saniye `1.5` saat görünür. Kaydetme gövdesi tarih anahtarı ve saniye yollar. Kirli olma, normalize taslak ile son yüklenen görünümün karşılaştırmasıdır. Kaydedilmemiş uyarı `NAlert` ile durur.

Kaydet, tek `PUT` atar. Buton yalnız kirliyken açıktır ve istek bitene kadar meşguldür. Başarıda `useMessage().success` bir kez çalışır, uyarı kalkar, yanıt yeni görünümdür. Hata taslağı ve uyarıyı bırakır; çevrilmiş kod sayfada durur.

Hafta değiştirmek aynı rotadır, ayrılma guard'ı çalışmaz. Kirliyse Naive `useDialog` onaylar; vazgeçince sorgu değişmez. Rota terkinde `onBeforeRouteLeave` aynı onayı kullanır. Yenileme ve sekme kapatma `beforeunload` ile sorar; bu metin tarayıcınındır, çeviri uygulama diyaloğundadır.

`en` ve `tr`: ızgara, gün adları, kaydet, kaydedilmemiş uyarı, onay, başarı. `VALIDATION_FAILED` ve `PROJECT_NOT_FOUND` mevcut hata metinleridir.

### API modülü ve Bruno

Controller iş kuralı taşımaz. Servis Prisma kullanır. Migration yalnız `pnpm --filter @abinest/api db:create-migration -- --name add-timesheet` ile üretilir ve uygulanmaz.

Bruno: `bruno/projects/time-get.bru` ve `bruno/projects/time-save.bru`. `{{baseUrl}}`, `{{accessToken}}`, `{{projectSlug}}`.

Servis testleri `projects.service.spec.ts` kalıbındadır: Prisma mock, şema sınırları, bütün projelerden satır, üyeliği olmayan çağıranda boş hafta, yabancı projede yazmanın olmaması, reddedilen kaydın yazmayı çağırmaması. `MEMBER` satırı test verisidir; HTTP ile üretilmez.

## Risks / Trade-offs

- [İki kaydetme iç içe geçer] → Üyelik satırı `FOR UPDATE`. Son tamamlanan kayıt kalır; sürüm hatası yoktur.
- [Başka üyenin satırı karışır] → Hafta görünümü yalnız çağıranın sürelerini okur.
- [Saat kayan nokta saniye üretir] → Taslak saniye tutar. Hücre çeyrek saat adımıyla saat gösterir.
- [`beforeunload` metni çevrilmez] → Uygulama içi onay çevrilidir. Tarayıcı kapatma metni tarayıcıya aittir.
- [`MEMBER` HTTP ile üretilemez] → Admin ve üye senaryoları testte üyelik satırıyla kurulur.

## Migration Plan

1. Şemayı ekle ve create-only migration üret. Migration'ı uygulama.
2. Sözleşme, API ve paneli birlikte yayınla. Eski istemci bu uçları çağırmaz.
3. Geri almak yeni tabloları düşürür. Proje ve üyelik verisi bu tablolara bağlı değildir.
