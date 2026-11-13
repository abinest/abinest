# Tasks

## 1. Sözleşme

- [x] 1.1 `packages/contracts/src/errors/error-code.ts` içine `PROJECT_ADMIN_NOT_REMOVABLE` ekle ve varsayılan durumunu `409` yap. `apps/api/src/projects/projects.service.spec.ts` içindeki `defaultStatusForCode` beklentisine bu kodu ekle. `pnpm --filter @abinest/contracts typecheck` ve `pnpm --filter @abinest/api test -- projects.service.spec.ts` geçtiğini doğrula.

## 2. API

- [x] 2.1 `ProjectsService` içine `removeMember` ekle. `findForCaller(..., { requireAdmin: true })` sonrası transaction'da hedef satırı `projectId` ve `userId` ile `FOR UPDATE` kilitle. Satır yoksa `MEMBERSHIP_NOT_FOUND`, rol `ADMIN` ise `PROJECT_ADMIN_NOT_REMOVABLE` ve `delete` yok, aksi halde yalnız `membership.delete` ile `projectId_userId`. `timesheet`, `joinToken` ve `memberJoined` çağrılmasın. `join-tokens.service.spec.ts` mock'una `membership.delete` ekle ve şunları doğrula: `MEMBER` silinir, `ADMIN` ve çağıranın kendi id'si `409` ile durur, olmayan üye `404`, `MEMBER` çağıran `403`, üye olmayan çağıran `404`, başarılı silmede `memberJoined` çağrılmaz. `pnpm --filter @abinest/api test -- join-tokens.service.spec.ts` geçtiğini doğrula.
- [x] 2.2 `ProjectsController` içine `DELETE :slug/members/:userId` ekle, `@HttpCode(204)`, gövde yok, `removeMember` çağırsın. `apps/api/src/projects/projects.controller.ts` içinde bu dekoratörlerin durduğunu doğrula.
- [x] 2.3 `bruno/projects/remove-member.bru` ekle: `DELETE {{baseUrl}}/projects/{{projectSlug}}/members/{{memberUserId}}`, bearer `{{accessToken}}`, gövde yok, durum `204`. Dosyada bu üç değişkenin ve `204` beklentisinin durduğunu doğrula.

## 3. Panel

- [x] 3.1 `projectsApi.removeMember` `DELETE /projects/:slug/members/:userId` yapsın ve gövde beklemeyen mevcut `http.delete` kalıbını kullansın. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 3.2 `en.ts` ve `tr.ts` içine `errors.PROJECT_ADMIN_NOT_REMOVABLE`, çıkarma etiketi, onay metni ve başarı metnini ekle. İki dosyada da bu anahtarların durduğunu doğrula.
- [x] 3.3 `ProjectMembersView` üye tablosunda yalnız `role === "MEMBER"` satırına `NPopconfirm` ile çıkarma koysun. Buton bitene kadar meşgul kalsın. Başarıda `useMessage().success` çıkarmayı adlandırsın ve üye sorgusunu geçersiz kılsın. Hata tablo akışında `NText` ve `messageFor` olsun. `ADMIN` satırında buton olmasın. `pnpm --filter @abinest/panel typecheck` geçtiğini ve şablonda `ADMIN` satırına çıkarma bağlanmadığını doğrula.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/api typecheck` ve `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [ ] 4.2 Üye ekranını tarayıcıda dene: `MEMBER` satırında onaylı çıkarma var, onay satırı listeden düşürür ve başarı mesajı çıkar; `ADMIN` satırında çıkarma yoktur.
