# Design

## Context

`Project` ve `Membership` var. `ProjectsService.findForCaller` slug ile projeyi okur: satır veya çağıranın üyeliği yoksa `PROJECT_NOT_FOUND`, admin gereken yazmada rol `MEMBER` ise `PROJECT_INSUFFICIENT_ROLE`. Platform `@Roles` bu controller'da yoktur. `NotificationModule` yalnızca `NOTIFICATION_ENABLED=true` iken yüklenir ve `@Global` olur; kapalıyken `NotificationService` yoktur. `notify()` satırı yazar, sonra BullMQ'ya iş koyar; kuyruk hatası `NOTIFICATION_QUEUE_FAILED` fırlatır. Panelde bildirim ekranı yoktur. Giriş `?redirect=` ile geri döner; kayıt her zaman panele gider ve girişteki kayıt linki bu sorguyu taşımaz. Bkz. proposal.md ve `specs/project-join-link/spec.md`.

## Goals / Non-Goals

**Goals:**

- Token üretme, listeleme ve kapatma mevcut üyelik kontrolünü kullansın.
- Kabul, üyeliği bildirimin öncesinde kalıcı yazsın. Bildirim kapalı veya kuyruk hatalı olsa da üyelik durur.
- Ham token admin listesinde tekrar görünsün.

**Non-Goals:**

- E-posta, üye çıkarma, rol değiştirme, bildirim kutusu.
- Token'ı hash'leyip linki yalnızca oluşturma anında göstermek.

## Decisions

### Şema

`JoinToken`: `id` cuid, `projectId`, `token` `@unique`, `expiresAt` nullable, `revokedAt` nullable, `createdById`, `createdAt`. `@@index([projectId, createdAt])`. Proje silinince token `onDelete: Cascade`. Tablo `join_tokens`. `User` ters ilişkisi yalnızca Prisma içindir.

Süre saklanmaz. `expiresAt` oluşturulurken hesaplanır: `unlimited` → `null`; `1h` / `1d` / `7d` / `30d` → 1 saat, 24 saat, 7 gün, 30 gün. Durum okumada türetilir: `revokedAt` doluysa `revoked`, aksi halde `expiresAt <= now` ise `expired`, değilse `active`.

Alternatif: süreyi ayrı kolon tutmak. Liste `expiresAt === null` ile süresizi ayırır; kolon gerekmez.

### Token

`node:crypto` `randomBytes(32).toString("base64url")`. Değer düz metin saklanır. Log'a yazılmaz. Admin listesi aynı değeri döner; panel URL'i `{origin}/join/{token}` kurar.

Alternatif: refresh token gibi yalnızca hash. Spec linkin listede tekrar görünmesini ister; hash elenir.

### Uçlar

Hepsi oturum ister. Admin uçları `findForCaller(..., { requireAdmin: true })` kullanır.

- `GET /projects/:slug/members` — `{ data: [{ userId, email, name, role }] }`. `name` `string | null`. Şifre yoktur. Cursor yoktur.
- `POST /projects/:slug/join-tokens` — gövde `.strict()`, `duration`: `unlimited | 30d | 7d | 1d | 1h`.
- `GET /projects/:slug/join-tokens` — `createdAt desc`. Öğe: `id`, `token`, `expiresAt` (ISO veya `null`), `status`, `createdAt`.
- `POST /projects/:slug/join-tokens/:id/revoke` — yalnız `active` iken `revokedAt` yazar. Kayıt yoksa `JOIN_TOKEN_NOT_FOUND`. Süresi dolmuş veya zaten kapalıysa `JOIN_TOKEN_INACTIVE`.
- `GET /join-tokens/:token` — üyelik yazmaz. Aktifse `{ projectName }`. Değilse `JOIN_TOKEN_INACTIVE`. Yoksa `JOIN_TOKEN_NOT_FOUND`.
- `POST /join-tokens/:token/accept` — proje yanıtını döner (`slug`, `membershipRole`).

`JOIN_TOKEN_NOT_FOUND` `404`, `JOIN_TOKEN_INACTIVE` `409`. Proje silinmişse token satırı da gittiği için kabul `JOIN_TOKEN_NOT_FOUND` döner.

Kabul transaction'ı: token aktif değilse yazma yok; üyelik varsa rolü değiştirmeden projeyi döner; yoksa `MEMBER` satırı ekler. Aynı kullanıcının eşzamanlı kabulü `@@unique([projectId, userId])` ihlalini yakalar ve mevcut üyeliği başarılı sayar. İki farklı kullanıcı aynı aktif token ile üye olur.

Alternatif: kabulü `GET` yapmak. Adres ön-yoklaması üyeliği açmasın diye elenir.

### Bildirim

`ProjectsService` `NotificationService`'i doğrudan enjekte etmez. `JoinNotifier` portu vardır. `NOTIFICATION_ENABLED=true` iken uygulama `NotificationJoinNotifier` bağlar ve `NotificationModule` zaten yüklü olduğu için `notify()` çağırır. Kapalıyken `DisabledJoinNotifier` hiçbir şey yazmaz.

Yeni `MEMBER` satırı commit edildikten sonra, projedeki her `ADMIN` için bir çağrı yapılır. `type` `project.member_joined`, kanal yalnız `in_app`, `data` içinde `projectSlug` ve `joinedUserId`. `title` ve `body` İngilizce'dir ve proje adı ile katılan e-postayı içerir. Zaten üye olan kabul bildirim yazmaz. `NOTIFICATION_QUEUE_FAILED` yakalanır, loglanır ve kabul yanıtı başarılı kalır. Satır kuyruktan önce yazılmış olabilir; üyelik geri alınmaz.

Alternatif: bildirimi üyelik transaction'ının içine almak. Kuyruk hatası üyeliği de düşürür; spec bunu istemez.

### Panel

`projects/:slug/members` (`project-members`) kabukta ve `requiresAuth`. `join/:token` (`project-join`) kabuğun dışında ve oturumsuz açılır. Liste aksiyonu yalnız `membershipRole === ADMIN` satırında `project-members` açar.

Üye ekranı iki tablo: üyeler (e-posta, rol) ve tokenlar (join URL, bitiş veya süresiz, durum). Rol `NSelect` ile `PATCH /projects/:slug/members/:userId` çağırır. Gövde yalnız `role` taşır. Son `ADMIN` `MEMBER` yapılamaz (`PROJECT_LAST_ADMIN`). Süre `NSelect`. Oluşturma, kapatma ve rol değişimi, başlatan kontrolü meşgul eder; hata `errors.<code>` ile sayfa akışında kalır; başarı `useMessage().success` ile eylemi adlandırır. URL satırda görünür. Kopyalama API çağrısı değildir.

Katıl ekranı yüklenince yalnızca `GET /join-tokens/:token` çağırır. Bu okuma oturum istemez. Aktif token proje adını gösterir. Oturum varsa katıl kontrolü de vardır. Oturum yoksa ekran giriş veya kayıt gerektiğini söyler ve seçilince `redirect` ile o ekrana gider; dönüş aynı `/join/:token` adresidir. Katıl, kabulden sonra `projects/:slug` açar ve proje listesini geçersiz kılar. Hatalı token katıl kontrolü sunmaz.

Giriş ve kayıt, `redirect` sorgusu tek `/` ile başlayan göreli bir yolsa oraya döner. `//` ve şema taşıyan değerler `/` olur. Girişteki kayıt linki mevcut `redirect` sorgusunu taşır. Kayıt bugün her zaman panele gittiği için bu dönüş kayıt ekranına da eklenir.

Hata metinleri `en` ve `tr` içinde `errors.JOIN_TOKEN_NOT_FOUND` ve `errors.JOIN_TOKEN_INACTIVE` olur.

### Bruno

`bruno/projects/` altında members, member role, join-token create, list, revoke. `bruno/join-tokens/` altında preview ve accept. `{{baseUrl}}` ve `{{accessToken}}`.

## Risks / Trade-offs

- [Ham token veritabanında durur] → Yalnızca o projenin admini listeler. Log'a yazılmaz. Hash, liste gereksinimini bozar.
- [Kabul adresi ve API yolu token taşır] → Yetenek URL'i budur. API gövdesine taşımak panel adresindeki sırrı kaldırmaz.
- [Kuyruk, satır yazıldıktan sonra düşer] → Üyelik kalır. Satır `in_app` teslimi olmadan durabilir. Bu dilimde kutu olmadığı için teslimin tamamlanması görünmez.
- [`redirect` açık yönlendirme olur] → Yalnızca tek `/` ile başlayan göreli yol izlenir.
- [Proje silinince token satırı gider] → Kabul `JOIN_TOKEN_NOT_FOUND` döner. Üyelik oluşmaz.

## Migration Plan

1. Migration yalnızca `pnpm --filter @abinest/api db:create-migration -- --name add-join-tokens` ile üretilir. Uygulama ve `db:push` bu değişikliğin parçası değildir.
2. Geri alma: migration uygulanmadıysa şema ve uçlar geri alınır. Uygulandıysa `join_tokens` boşken down yeterlidir. Üyelik tablosu bu dilimde değişmez.

## Open Questions

Yok.
