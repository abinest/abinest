# Design

## Context

Üye listesi ve rol değiştirme `ProjectsService` içindedir. Admin yazmaları `findForCaller(..., { requireAdmin: true })` ile gider: proje veya çağıranın üyeliği yoksa `PROJECT_NOT_FOUND`, rol `MEMBER` ise `PROJECT_INSUFFICIENT_ROLE`. Rol düşürme, son `ADMIN` için `memberships` satırlarını `FOR UPDATE` ile kilitler ve `PROJECT_LAST_ADMIN` döner. `Timesheet.userId` üyeliğe yabancı anahtar değildir; hafta okuması yalnızca çağıranın güncel üyeliklerinin projelerini seçer. Katılım kabulü, üyelik yoksa `MEMBER` satırı açar. Bkz. proposal.md ve `specs/project-membership/spec.md`.

## Goals / Non-Goals

**Goals:**

- Silme, mevcut admin kapısını ve rol değiştirmedeki satır kilidini kullansın.
- Yalnız üyelik satırı silinsin. Saat, giriş başlığı, token ve bildirim yolu değişmesin.

**Non-Goals:**

- Kendini çıkarma, `ADMIN` satırını silme, saat kaydını silme veya arşivleme.
- Çıkarılan kişiye bildirim.

## Decisions

### Uç

`DELETE /projects/:slug/members/:userId`. Gövde yok. Başarı `204`. Oturum zorunlu. `findForCaller` admin ister; platform rolü bu kapıyı açmaz.

Hedef transaction içinde kilitlenir, sonra silinir:

1. `SELECT id FROM "memberships" WHERE "projectId" = ? AND "userId" = ? FOR UPDATE`
2. Satır yoksa `404` `MEMBERSHIP_NOT_FOUND`.
3. `role` `ADMIN` ise `409` `PROJECT_ADMIN_NOT_REMOVABLE` ve `delete` çağrılmaz. Çağıranın kendi id'si de bu daldadır; ayrı kod yoktur.
4. Aksi halde `membership.delete` yalnız `projectId_userId` anahtarıyla çalışır.

`PROJECT_ADMIN_NOT_REMOVABLE` sözleşmede `409` olur. `PROJECT_LAST_ADMIN` rol düşürmede kalır. İki yönetici varken biri diğerini yine çıkaramaz; önce `PATCH` ile `MEMBER` yapılır.

Alternatif: `ADMIN` silmeyi `403` `PROJECT_INSUFFICIENT_ROLE` yapmak. Çağıranın yetkisi yeter; korunan hedeftir. `409` rol çakışmasıyla aynı ailede durur.

Alternatif: kilitsiz `findUnique` sonra `delete`. Eşzamanlı rol yükseltmesi `ADMIN` satırını silebilir. Rol düşürmedeki `FOR UPDATE` bunu kapatır.

### Veri

Prisma şeması ve migration yok. `onDelete` üyeliği saat tablosuna bağlamaz; silme kodu `timesheet` veya `joinToken` çağırmaz. `ProjectNotifier.memberJoined` çağrılmaz. Kabul yolu aynı kalır: aktif token, üyeliği silinmiş kullanıcıya yeniden tek `MEMBER` satırı açar. Hafta okuması üyelik süzgecinde kaldığı için eski süreler üyelik dönünce yine görünür.

### Panel

`ProjectMembersView` üye tablosuna, proje silmedeki `NPopconfirm` ile aynı onay kalıbını ekler. Buton yalnız `row.role === "MEMBER"` satırındadır. Onay, `projectsApi` üzerinden `DELETE` çağırır. Buton bitene kadar meşgul kalır. Hata `NText` ve `errors.<code>` ile tablo akışında durur. Başarı `useMessage().success` ile çıkarmayı adlandırır ve üye sorgusunu geçersiz kılar. Ekran açık kalır.

`en.ts` ve `tr.ts`: `errors.PROJECT_ADMIN_NOT_REMOVABLE`, çıkarma, onay ve başarı anahtarları.

### Bruno

`bruno/projects/remove-member.bru`: `DELETE {{baseUrl}}/projects/{{projectSlug}}/members/{{memberUserId}}`, bearer `{{accessToken}}`, gövde yok, `204`.

## Risks / Trade-offs

- [Çıkan kişinin saatleri haftalık gridde görünmez] → Satırlar durur. Aktif token ile üyelik geri gelince mevcut hafta okuması onları yine seçer. Ayrı rapor bu change'de yok.
- [Liste eskiyken `MEMBER` görünen satır `ADMIN` olmuş olabilir] → Buton yüklenen role bakar. Kilitli silme `PROJECT_ADMIN_NOT_REMOVABLE` döner ve satır durur.
- [Geri alma üyeliği geri getirmez] → Şema değişmediği için geri alma yalnız ucu ve butonu kaldırır. Silinmiş üyelik token ile yeniden katılır.

## Migration Plan

Şema adımı yok. API ve panel birlikte çıkar. Eski panel yeni ucu çağırmaz. Yeni panel eski API'de bu yolu bulamaz; birlikte çıkmak bunu kapatır. Geri almada migration çalıştırılmaz.
