# Tasks

## 1. Sözleşme

- [x] 1.1 `packages/contracts/src/projects/` altına proje yanıtı, liste sorgusu ve create/update gövdelerini ekle ve paket indeksinden dışa aç. Yanıt `id`, `name`, `description` (`string | null`), `slug`, `membershipRole` (`ADMIN` | `MEMBER`) ve ISO `createdAt` / `updatedAt` taşısın. Liste `createCursorQuerySchema` ile `createdAt` ve `name` sıralasın, filtre şeması olmasın, sayfa `createCursorPageSchema` olsun. Create `.strict()` olsun: `name` trim 1–120, `description` trim en fazla 500 veya `null` ve opsiyonel. Update `.strict()` olsun ve `name` veya `description` alanlarından en az birini istesin. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula. `slug` anahtarının ve boş güncellemenin reddi 3.2 birim testinde doğrulanır.
- [x] 1.2 `PROJECT_NOT_FOUND` kodunu `404` ve `PROJECT_INSUFFICIENT_ROLE` kodunu `403` ile `errorCodeSchema` ve `DEFAULT_STATUS_BY_CODE` içine ekle. API birim testinde `defaultStatusForCode` değerlerinin bu statuslerle eşleştiğini doğrula.

## 2. Şema

- [x] 2.1 `MembershipRole` (`ADMIN` | `MEMBER`), `Project` (`slug` tekil, `description` nullable) ve `Membership` (`@@unique([projectId, userId])`, `@@index([userId])`, proje ve kullanıcıda `onDelete: Cascade`) modellerini `schema.prisma` içine ekle. `User` ters ilişkisini bağla. Tablolar `projects` ve `memberships` olsun. `pnpm --filter @abinest/api db:create-migration -- --name add-projects` ile migration üret ve uygulatma. Üretilen SQL'de iki tablonun, slug tekil indeksinin ve üyelik tekil çiftinin durduğunu doğrula.

## 3. API

- [x] 3.1 `apps/api/src/projects/slug.ts` içine bağımlılıksız slug üretimini yaz. `İş Takibi` → `is-takibi` olsun; Türkçe harfler çevrilsin, taban 48 karaktere kesilsin, boş sonuç `project` olsun. Bu eşleşmeleri birim testle doğrula.
- [x] 3.2 `apps/api/src/projects/` modülünü yaz ve `AppModule`'e bağla. `POST /projects` proje ile çağıranın `ADMIN` üyeliğini aynı transaction'da yazsın. Slug istemciden gelmesin; çakışmada `-2`, `-3` soneki ve tekil indeks ihlalinde yeniden deneme kullanılsın. Update slug'ı değiştirmesin. Liste yalnızca çağıranın üyeliklerini, `limit + 1`, `buildCursorPage`, imleç proje `id` ve varsayılan `createdAt desc` ile dönsün. `GET`, `PATCH` ve `DELETE` slug kullansın. Proje veya üyelik yoksa `PROJECT_NOT_FOUND`; `PATCH` / `DELETE` sırasında rol `MEMBER` ise `PROJECT_INSUFFICIENT_ROLE` ve kayıt değişmeden kalsın. Delete `204` dönsün ve üyelikleri birlikte silsin. Platform `ADMIN` üye değilse listeye ve okumaya girilmesin. `MEMBER` satırını test Prisma ile yazsın; HTTP ile `MEMBER` atayan uç olmasın. Servis birim testinde create, slug çakışması, rename sonrası sabit slug, liste izolasyonu, outsider `404`, `MEMBER` için `403` ve delete sonrası okumanın `404` olduğunu doğrula.
- [x] 3.3 `bruno/projects/` altına create, list, get, update ve delete isteklerini ekle. Dosyalarda `{{baseUrl}}` ve bearer `{{accessToken}}` kullanıldığını, create/update gövdelerinde `slug` olmadığını ve delete'in slug path'inde olduğunu doğrula.

## 4. Panel

- [x] 4.1 `src/api/projects.api.ts` ve query key'leri ekle. Kabuk altına `projects`, `projects/new` ve `projects/:slug` route'larını `requiresAuth` ile tanımla. `projects/new`, slug rotasından önce gelsin. Slug `new` ayrılsın. Sidebar projeler girişi her giriş yapmış kullanıcıda görünsün. Liste oluşturma formu taşımasın; form `/projects/new` ekranında olsun ve başarıda dönen slug ile `/projects/:slug` açılsın. Proje sayfası ad, açıklama, salt okunur slug (`Slug` etiketi) ve üyelik rolünü göstersin. Ad güncellemesi slug'ı yenilesin ve panel yeni slug'a gitsin. Rol `ADMIN` ise düzenleme ve silme olsun; silme sonrası listeye dönülsün. Rol `MEMBER` ise düzenleme ve silme sunulmasın. `PROJECT_NOT_FOUND` ve `PROJECT_INSUFFICIENT_ROLE` metinlerini `en.ts` ve `tr.ts` içine ekle. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.

## 5. Doğrulama

- [x] 5.1 `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck` ve `pnpm --filter @abinest/contracts typecheck` komutlarının geçtiğini doğrula.
