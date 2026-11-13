# Tasks

## 1. Contract and message author stamp

- [x] 1.1 `messageAuthorSchema` required nullable `avatarUpdatedAt` (ISO string or Date, null when none) kazansın. URL veya storage key alanı eklenmesin. `pnpm --filter @abinest/contracts typecheck` geçsin.
- [x] 1.2 `messageAuthorSelect` ve `toMessageAuthor` / `toMessage` damgayı taşısın. Message list/get/create ve realtime `message.created` aynı mapper’ı kullansın. `messages.service.spec` author fixture’ına damgayı ekle; avatar’lı ve avatar’sız list senaryolarını doğrula. `pnpm --filter @abinest/api test` ilgili spec’lerle geçsin.

## 2. Public avatar GET

- [x] 2.1 `AuthModule` `AuthService` export etsin. `UsersModule` onu import etsin. `UsersController` üzerindeki `@Roles("ADMIN")` kalkmasın.
- [x] 2.2 `GET /users/:userId/avatar` için admin’siz controller ekle: `AvatarSizeQueryDto`, session cookie, mevcut `getAvatar` byte/header davranışı (`image/webp`, `Content-Length`, private immutable cache, ETag). Bilinmeyen kullanıcı ve damgasız/eksik nesne `404` `AVATAR_NOT_FOUND` olsun (`USER_NOT_FOUND` sızmasın). Storage kapalıyken mevcut `/auth/me/avatar` ile aynı şekilde kullanılamasın. Upload/delete `/auth/me/avatar`’da kalsın.
- [x] 2.3 Service spec: non-admin başka kullanıcının `thumb`’unu okur, kendi id `sm` okur, damgasız ve bilinmeyen id `AVATAR_NOT_FOUND`, storage yokken okuma yok. `bruno/users/` altına GET örneği ekle. `pnpm --filter @abinest/api test` geçsin.

## 3. Panel room faces

- [x] 3.1 Panel’de `{API_BASE_URL}/users/{userId}/avatar?size=&v=` URL helper’ı (axios yok). `PersonAvatar` damga + id varsa `thumb` `src`, initials `#fallback` ve `src` yokken; img error initials’e düşsün. `UserMenu` initials yedeği kırılmasın. Mesaj/thread `PersonAvatar` çağrıları yazarı olduğu gibi geçsin.
- [x] 3.2 Outbox yazar damgasını oturum `avatarUpdatedAt` değerinden kopyalasın (enqueue ve failed restore). Axios/blob avatar fetch eklenmesin. Dizin özel oda satırı ve oda başlığı metin kalsın. `pnpm --filter @abinest/panel typecheck` geçsin.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/panel typecheck` ve ilgili lint/test scriptleri geçsin. Elle: damgalı yazar lead satırında foto, damgasız initials, img 404 initials, thread cevap yüzü, ardışık satır boş kolon, outbox kendi fotoğrafı, profil `/auth/me/avatar` önizlemesi bozulmasın, USER rolü `GET /users/:id` JSON’da hâlâ 403, `GET /users/:id/avatar` 200.
