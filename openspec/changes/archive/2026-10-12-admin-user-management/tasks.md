# Tasks

## 1. Sözleşme

- [x] 1.1 `packages/contracts` içine admin kullanıcı şemalarını ekle ve paket indeksinden dışa aç: liste sorgusu (`createdAt` ve `email` sıralaması, opsiyonel `role` ve `email` filtresi, cursor zarfı) ve en az bir alan isteyen güncelleme gövdesi (`name` trim 1–120 veya `null`, `role`). `publicUser` yanıtında şifre hash'i alanı olmasın. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula. Boş gövde reddi ve geçerli gövde kabulü 2.2 birim testinde doğrulanır.
- [x] 1.2 `USER_LAST_ADMIN` kodunu `errorCodeSchema` ve `DEFAULT_STATUS_BY_CODE` içine `409` ile ekle. API birim testinde `defaultStatusForCode("USER_LAST_ADMIN")` değerinin `409` olduğunu doğrula.

## 2. API

- [x] 2.1 `apps/api/src/users/` modülünü yaz ve `AppModule`'e bağla. `GET /users`, `GET /users/:id` ve `PATCH /users/:id` `@Roles("ADMIN")` taşısın. Liste `limit + 1`, `buildCursorPage`, imleç `id`, sıralamadan sonra `id` bağı ve varsayılan `createdAt desc` kullansın. E-posta filtresi büyük/küçük harf duyarsız alt dizgi olsun. Yanıt ISO tarihli public kullanıcı olsun, `passwordHash` seçilmesin. Eksik id `USER_NOT_FOUND` dönsün. Servis birim testinde liste filtresini, eksik kaydı ve hash'in yanıtta olmadığını doğrula.
- [x] 2.2 Rol `ADMIN` → `USER` güncellemesini transaction içinde yap: `ADMIN` satırlarını `FOR UPDATE` ile kilitle, hedef dışında admin yoksa `USER_LAST_ADMIN` fırlat ve yazma. Başka admin varken düşürme, `USER` → `ADMIN` yükseltme ve son adminin yalnızca isim güncellemesi başarılı olsun. Güncelleme şeması boş gövdeyi reddetsin, isim veya rol içeren gövdeyi kabul etsin. Bu durumları birim testle doğrula.
- [x] 2.3 `bruno/users/` altına list, get ve update isteklerini ekle. Üç dosyada `{{baseUrl}}` ve bearer `{{accessToken}}` kullanıldığını ve gövdelerin sözleşme alanlarıyla eşleştiğini doğrula.

## 3. Panel

- [x] 3.1 `src/api/users.api.ts` ve query key'leri ekle. `/users` liste ve `/users/:id` detay route'larını `requiresRole: "ADMIN"` ile tanımla. Guard, rol yetmezse dashboard'a yönlendirsin. Sidebar öğesi yalnızca `ADMIN` oturumunda görünsün. Liste imleçle "daha fazla" yüklesin; detay isim ve rolü güncellesin. `USER_LAST_ADMIN` metnini `en.ts` ve `tr.ts` içine ekle. Tablo primitivi yoksa shadcn table ekle. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @abinest/api test` ve `pnpm --filter @abinest/api typecheck` komutlarının geçtiğini doğrula.
