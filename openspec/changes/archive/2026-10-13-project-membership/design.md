# Design

## Context

Şemada `User` var; `Project` ve üyelik yok. Global JWT guard oturumsuz isteği `401` yapar. `@Roles` platform `User.role` içindir ve `ADMIN` hiyerarşide `USER` gereksinimini karşılar. Proje yetkisi bu guard'a bağlanamaz: platform admini üye değilse projeyi görmez. Liste sözleşmesi `createCursorQuerySchema` ve `buildCursorPage` (`limit + 1`, imleç `id`). Panel Naive UI, TanStack Query ve `errors.<ErrorCode>` i18n kullanır. Kullanıcı listesi `apps/api/src/users/` ve `apps/panel/src/views/users/` kalıbındadır. URI versioning varsayılanı `1` olduğu için uçlar `/api/v1` altındadır. Bkz. proposal.md ve `specs/project-membership/spec.md`.

## Goals / Non-Goals

**Goals:**

- Proje ve üyelik tek transaction'da yazılsın. Slug yarışı tekil indekste kırılsın.
- Üyelik kontrolü platform `@Roles` guard'ından ayrı dursun.
- `MEMBER` davranışı, bu dilimde atanmasa da servis testinde doğrudan satır yazılarak doğrulansın.

**Non-Goals:**

- Davet, üye listesi, rol değiştirme, kanal, zaman kaydı, poker.
- Yeni bir slug kütüphanesi eklemek.

## Decisions

### Şema

`MembershipRole`: `ADMIN` | `MEMBER`.

`Project`: `id` cuid, `name`, `slug` `@unique`, `description` nullable, `createdAt`, `updatedAt`. Tablo `projects`.

`Membership`: `id` cuid, `projectId`, `userId`, `role`, zaman damgaları. `@@unique([projectId, userId])`, `@@index([userId])`. Proje ve kullanıcı silinince üyelik `onDelete: Cascade`. Tablo `memberships`.

`User` üzerindeki ters ilişki yalnızca Prisma içindir.

Alternatif: yalnızca `ownerId`. Davette ikinci bir sahiplik modeli açılır; elendi.

### Slug

`apps/api/src/projects/slug.ts` içinde saf fonksiyon. Türkçe harfler çevrilir (`çğışöü` ve büyükleri), kalan metin küçültülür, `[a-z0-9]` dışı tire olur, tekrarlar ve kenar tireler düşer, taban 48 karaktere kesilir. Boş sonuç `project` olur. `İş Takibi` → `is-takibi`.

Create ve ad güncellemesi, transaction içinde tabanı ve `taban-<sayı>` eşleşmelerini okur, ilk boş adayı seçer. Projenin kendi slug'ı çakışma sayılmaz. Yazma `slug` tekil indeksine takılırsa aday bir sonraki sonek ile yeniden denenir. Üst sınır aşılırsa işlem başarısız olur. Yalnızca açıklama güncellemesi slug'ı değiştirmez. Adres değişince panel yeni slug'a gider.

Alternatif: `slugify` paketi. Tek harita için bağımlılık gerekmez.

### Yetki

`GET /projects/:slug`, `PATCH` ve `DELETE` slug ile projeyi ve çağıranın üyelik satırını okur. Proje yoksa veya çağıranın satırı yoksa `PROJECT_NOT_FOUND` (`404`). `PATCH` ve `DELETE` için satır varsa ve rol `ADMIN` değilse `PROJECT_INSUFFICIENT_ROLE` (`403`). Liste `where: { memberships: { some: { userId } } }` ile sınırlıdır. Çağıran `@CurrentUser()` ile gelir. Platform `@Roles` bu controller'da yoktur.

`MEMBER` satırı üretmek için HTTP yoktur. `403` senaryosu, testte Prisma ile `MEMBER` üyelik yazarak kurulur.

### Sözleşme

`packages/contracts/src/projects/`. Proje yanıtı: `id`, `name`, `description` (`string | null`), `slug`, `membershipRole` (`ADMIN` | `MEMBER`), `createdAt`, `updatedAt` (ISO). Liste `createCursorPageSchema`. Sıralanabilir alanlar `createdAt` ve `name`. Varsayılan `createdAt desc`, sonra `id`. Filtre yok.

Create gövdesi `.strict()`: `name` (trim, 1–120), `description` (trim, en fazla 500, `null` olabilir, opsiyonel). Boş açıklama `null` saklanır. `slug` anahtarı `422` / `VALIDATION_FAILED` olur.

Update gövdesi `.strict()` ve en az bir alan ister: `name` ve/veya `description`. Açıklama gönderilmezse durur; `null` veya boş string `null` yazar.

Hata kodları `errorCodeSchema` içine eklenir: `PROJECT_NOT_FOUND` `404`, `PROJECT_INSUFFICIENT_ROLE` `403`.

### API modülü

`apps/api/src/projects/` controller, service, mapper, DTO. `AppModule` import eder. Controller'da iş kuralı yok. `POST /projects`, `GET /projects`, `GET /projects/:slug`, `PATCH /projects/:slug`, `DELETE /projects/:slug`. Delete `204` döner. Create, proje ve `ADMIN` üyeliği aynı transaction'da yazar.

Bruno: `bruno/projects/` altında create, list, get, update, delete. `{{baseUrl}}` ve `{{accessToken}}`.

Migration yalnızca `pnpm --filter @app/api db:create-migration -- --name add-projects` ile üretilir. Migration uygulanmaz.

### Panel

Route'lar uygulama kabuğunda, `requiresAuth`: `projects`, `projects/new` ve `projects/:slug`. `projects/new`, `:slug` rotasından önce durur. Slug `new` oluşturma adresine ayrılır; `claimSlug` bu tabanı dolu sayar ve `new-2` verir. Sidebar girişi her giriş yapmış kullanıcıda görünür; platform admin koşulu yoktur.

Liste: Naive UI tablo ve oluşturma ekranına giden düğme. Slug sütununun etiketi `Slug` olur. Form `/projects/new` üzerindedir. Başarıda `projects/:slug` açılır. Proje sayfası adı, açıklamayı, salt okunur slug'ı (`Slug` etiketi) ve üyelik rolünü gösterir. `ADMIN` için düzenleme formu ve silme vardır; silme sonrası listeye dönülür. `MEMBER` için düzenleme ve silme yoktur. Sunucu durumu TanStack Query'dedir. Hata metinleri `en` ve `tr` içinde `errors.PROJECT_NOT_FOUND` ve `errors.PROJECT_INSUFFICIENT_ROLE` olur.

## Risks / Trade-offs

- [Eşzamanlı create aynı slug'ı seçer] → Tekil indeks ve sonek ile yeniden deneme. İkisi de başarılı olur, slug'lar ayrılır.
- [Üye olmayan ile olmayan slug aynı `404`] → Varlık sızmaz. İstemci ikisini ayırt edemez; bu kasıtlıdır.
- [`MEMBER` HTTP ile üretilemez] → `403` senaryosu testte satır yazarak kurulur. Davet bu kuralı bozmadan üstüne gelir.
- [Türkçe `I` / `ı` haritası URL için sadeleştirilir] → İkisi de `i` olur. Okunaklı adres, dilbilimsel küçük harf değil.

## Migration Plan

1. Create-only migration üretilir. Uygulama ve `db:push` bu değişikliğin parçası değildir.
2. Geri alma: migration uygulanmadıysa şema ve modül geri alınır. Uygulandıysa proje tabloları boşken down migration yeterlidir; bu dilimde başka tablo projeye bağlanmaz.

## Open Questions

Yok.
