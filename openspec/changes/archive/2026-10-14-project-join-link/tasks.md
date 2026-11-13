# Tasks

## 1. Sözleşme

- [x] 1.1 `packages/contracts/src/projects/` altına katılım şemalarını ekle ve `projects/index.ts` üzerinden dışa aç. Süre `unlimited | 30d | 7d | 1d | 1h` olsun. Oluşturma gövdesi `.strict()` ve yalnız `duration` taşısın. Token yanıtı `id`, ham `token`, `expiresAt` (`string | null`), `status` (`active | expired | revoked`) ve ISO `createdAt` taşısın. Üye öğesi `userId`, `email`, `name` (`string | null`) ve `role` (`ADMIN | MEMBER`) taşısın; üye listesi `{ data }` olsun, cursor olmasın. Token önizlemesi `projectName` taşısın. Kabul, mevcut proje yanıtını dönsün. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 `JOIN_TOKEN_NOT_FOUND` kodunu `404` ve `JOIN_TOKEN_INACTIVE` kodunu `409` ile `errorCodeSchema` ve `DEFAULT_STATUS_BY_CODE` içine ekle. API birim testinde `defaultStatusForCode` değerlerinin bu statuslerle eşleştiğini doğrula.

## 2. Şema

- [ ] 2.1 `JoinToken` modelini `schema.prisma` içine ekle: `token` `@unique`, `expiresAt` ve `revokedAt` nullable, `createdById`, `@@index([projectId, createdAt])`, projede `onDelete: Cascade`. Tablo `join_tokens` olsun. `Project` ve `User` ters ilişkilerini bağla. `pnpm --filter @abinest/api db:create-migration -- --name add-join-tokens` ile migration üret ve uygulatma. Üretilen SQL'de tablonun, token tekil indeksinin ve proje cascade'inin durduğunu doğrula.

## 3. API

- [x] 3.1 Süre ve durum hesabını saf fonksiyon olarak yaz. `unlimited` expiry yazmasın; `1h`, `1d`, `7d` ve `30d` sırasıyla 1 saat, 24 saat, 7 gün ve 30 gün eklesin. `revokedAt` doluysa `revoked`, aksi halde süresi geçmişse `expired`, değilse `active` olsun. Bu eşleşmeleri birim testle doğrula.
- [x] 3.2 Üye listesi, token üretme, listeleme, kapatma, önizleme ve kabulü `apps/api/src/projects/` içine ekle. Admin uçları `findForCaller` ile `requireAdmin` kullansın. `MEMBER` `403` / `PROJECT_INSUFFICIENT_ROLE` alsın. Üye olmayan ve platform admini üye değilse `404` / `PROJECT_NOT_FOUND` alsın. Token `randomBytes(32)` base64url olsun ve loglanmasın. Liste `createdAt desc` ve ham token dönsün. Kapatma yalnız `active` token'da `revokedAt` yazsın; yoksa `JOIN_TOKEN_NOT_FOUND`, aktif değilse `JOIN_TOKEN_INACTIVE`. Önizleme üyelik yazmasın. Kabul, yoksa `MEMBER` satırını transaction'da yazsın ve proje yanıtını dönsün; mevcut üyeliği ve rolü korusun; üyelik tekil ihlalini başarı saysın. İki farklı kullanıcı aynı aktif token ile üye olabilsin. Proje silinince token cascade ile gitsin ve kabul `JOIN_TOKEN_NOT_FOUND` dönsün. `JoinNotifier` portunu ekle: `NOTIFICATION_ENABLED` kapalıyken no-op, açıkken `NotificationService.notify` ile her `ADMIN` için `project.member_joined` / `in_app` satırı yazsın. `data` slug ve katılan kullanıcı id'sini taşısın; başlık ve gövde İngilizce olsun ve proje adı ile e-postayı içersin. Katılan kişiye ve zaten üye olan kabule satır yazılmasın. `NOTIFICATION_QUEUE_FAILED` yakalansın, üyelik kalsın, kabul başarılı dönsün. Servis birim testinde bu senaryoları doğrula.
- [x] 3.3 `bruno/projects/` altına members, join-token create, list ve revoke isteklerini, `bruno/join-tokens/` altına preview ve accept isteklerini ekle. Dosyalarda `{{baseUrl}}` ve bearer `{{accessToken}}` kullanıldığını, create gövdesinin yalnız `duration` taşıdığını ve revoke'un token id path'inde olduğunu doğrula.

## 4. Panel

- [x] 4.1 Proje listesine, yalnız `membershipRole === ADMIN` satırında `/projects/:slug/members` açan bir aksiyon ekle. `project-members` rotasını kabukta ve `requiresAuth` ile tanımla. Ekran üye e-postası ve rolünü, token join URL'ini (`/join/{token}`), bitiş veya süresiz halini ve durumu göstersin. Süre seçimi `unlimited`, `30d`, `7d`, `1d`, `1h` olsun. Oluşturma ve kapatma, başlatan kontrolü meşgul etsin; hata `errors.<code>` ile sayfa akışında kalsın; başarı eylemi adlandıran kısa onay göstersin. `MEMBER` bu rotada `PROJECT_INSUFFICIENT_ROLE` metnini görsün ve oluşturma veya kapatma sunulmasın. `JOIN_TOKEN_NOT_FOUND` ve `JOIN_TOKEN_INACTIVE` metinlerini `en.ts` ve `tr.ts` içine ekle. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 4.2 `join/:token` rotasını kabukta ve `requiresAuth` ile tanımla. Yükleme yalnız token önizlemesi yapsın ve üyelik yazmasın. Aktif token proje adını ve katıl kontrolünü göstersin. Katıl, yeni üyede ve zaten üyede `/projects/:slug` açsın ve proje listesini geçersiz kılsın. Hatalı token katıl kontrolü sunmasın ve çevrilmiş hata kodunu göstersin. Giriş ve kayıt, `redirect` tek `/` ile başlayan göreli yolsa oraya dönsün; `//` ve şema taşıyan değer `/` olsun. Girişteki kayıt linki bu sorguyu taşısın. Kayıt sonrası dönüşün `/join/:token` ekranına geldiğini kodda doğrula.

## 5. Doğrulama

- [x] 5.1 `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck` ve `pnpm --filter @abinest/contracts typecheck` komutlarının geçtiğini doğrula.
