# Design

## Context

`User.role` `USER | ADMIN`. `RolesGuard` ve `@Roles(...)` claim rank'ine bakar; `ADMIN`, `USER` gereksinimini karşılar, tersi `403` / `AUTH_INSUFFICIENT_ROLE` olur. Global JWT guard oturumsuz isteği `401` yapar. `GET /auth/me` ve login, `toPublicUser` ile `passwordHash` düşürür. Liste sözleşmesi `createCursorQuerySchema` / `buildCursorPage` ve bildirim listesinde `limit + 1` olarak duruyor. Panelde users route'u, rol meta'sı ve tablo componenti yok; hatalar `errors.<ErrorCode>` ile çevriliyor. Bkz. proposal.md.

## Goals / Non-Goals

**Goals:**

- Admin kullanıcı listesi, detay ve isim/rol güncellemesi tek bir users modülünde dursun.
- Son admin düşürme, sayım ile yazmanın yarışında da `USER_LAST_ADMIN` ile kırılsın.
- Panel menüsü ve route'u rolü istemcide gizlesin; yetki yine API'de kalsın.

**Non-Goals:**

- Access token'ı düşürme anında iptal etmek. Refresh zaten rolü veritabanından okur.
- Şema, migration veya `AuthService.register` değişikliği.

## Decisions

### Ayrı users modülü

`apps/api/src/users/` controller, service ve DTO'yu tutar. `AppModule` onu import eder. Controller'da iş kuralı yok; Prisma yalnızca servistedir. `@Roles("ADMIN")` üç route'ta da vardır.

Alternatif: uçları `AuthController` altına koymak. `auth/me` oturan kişiyi, bu uçlar başkasını yönetir.

### Sözleşme `@abinest/contracts` içinde

Yeni `users` şeması `publicUserSchema` öğesini tekrarlar, liste sorgusunu `createCursorQuerySchema` ile kurar. Sıralanabilir alanlar `createdAt` ve `email`. Filtre: `role` (`USER` | `ADMIN`, opsiyonel) ve `email` (opsiyonel alt dizgi). Güncelleme gövdesi `name` (trim, 1–120 veya `null`) ve `role` alanlarından en az birini ister. `USER_LAST_ADMIN`, `errorCodeSchema` ve `DEFAULT_STATUS_BY_CODE` içinde `409` olur.

Alternatif: DTO'yu yalnızca API'de tutmak. Panel aynı şemayla form ve sorgu kurduğu için paylaşılır.

### Liste, bildirim sayfasıyla aynı zarf

Servis `take: limit + 1` ve `buildCursorPage` kullanır. İmleç kullanıcı `id`'sidir. `orderBy`, istenen alandan sonra `id` bağlar; böylece aynı `createdAt` veya e-posta sayfayı kaydırmaz. Varsayılan sıra `createdAt desc`, sonra `id`. E-posta filtresi Prisma `contains` + `mode: insensitive` olur. Yanıt `passwordHash` seçmeden `publicUser` alanlarına map edilir; tarihler ISO string olur.

### Son admin kilidi

İsim-only güncelleme kilit almaz. Rol `ADMIN` → `USER` olacaksa güncelleme bir transaction içindedir: `role = ADMIN` satırları `FOR UPDATE` ile kilitlenir, hedef satır okunur, hedef dışında admin sayısı sıfırsa `AppException(ErrorCode.USER_LAST_ADMIN)` fırlatılır ve yazılmaz. Sayı en az birse rol güncellenir. İki eşzamanlı düşürme aynı kilit sırasında bekler; ikincisi sıfır kalan admin görür.

Alternatif: önce `count`, sonra `update`. İki admin birbirini aynı anda düşürebilir.

### Panel

`/users` liste ve `/users/:id` detay, `meta.requiresAuth` ve `meta.requiresRole: "ADMIN"`. Guard, oturum rolü yetmiyorsa dashboard'a yollar. Sidebar öğesi `user.role === "ADMIN"` iken eklenir. Liste ve detay TanStack Query ile `src/api/users.api.ts` çağırır; sunucu verisi Pinia'ya yazılmaz. `USER_LAST_ADMIN` metni `en.ts` ve `tr.ts` içine eklenir. Tablo primitivi yoksa shadcn table eklenir; sayfalama imleçle "daha fazla" olur.

Bruno: `bruno/users/` altında list, get, update.

## Risks / Trade-offs

- [Düşürülen adminin access token'ı süre dolana kadar `ADMIN` claim'i taşır] → Refresh yeni rolü basar. Bu değişiklik oturum iptal etmez.
- [İstemci menüyü gizler, API yine de yetkilidir] → `USER` doğrudan URL açsa da guard ve API `403` üretir.
- [`FOR UPDATE` tüm admin satırlarını kilitler] → Admin sayısı küçüktür. İsim güncellemesi bu kilide girmez.

## Migration Plan

1. Sözleşme ve hata kodu, ardından API ve panel birlikte çıkar. Şema değişmediği için migration yoktur.
2. Geri alma: users modülünü, panel route'unu ve hata kodunu çıkarmak yeter. Mevcut roller durur.

## Open Questions

Yok.
