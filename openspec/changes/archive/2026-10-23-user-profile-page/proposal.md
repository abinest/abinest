# Proposal

## Why

Kullanıcı kendi `name`, avatar ve şifresini yönetecek bir yüzeye sahip değil. Admin başkasının adını değiştirebiliyor; self-serve profil ve güvenlik yok. Files / image-process hazır; avatar bunları File ACL’ine bağlamak yerine profile-owned storage ile çözülmeli. Odadaki avatar gösterimi bu change’in dışında.

## What Changes

- Oturumlu kullanıcı kendi `name` alanını güncelleyebilir; email ve role salt okunur kalır.
- Profile-owned avatar: upload, `ImageProcessService` ile `thumb` + `sm` webp varyantları, storage anahtarları `users/{userId}/avatar-*.webp`. `File` satırı yok. Self-only avatar okuma/silme. Oda / `PersonAvatar` gerçek foto göstermez (initials kalır).
- Prisma `User` modeline nullable `avatarUpdatedAt` eklenir (null = avatar yok; set = cache bust). Delta spec her şema alanını sayar. Backfill yoktur.
- Şifre değişimi: mevcut şifre doğrulama + yeni şifre; başarıda diğer refresh token family’leri iptal edilir, mevcut oturum kalır.
- Panel: `/profile` sayfası (Profil: name + avatar; Güvenlik: şifre). Account menüden giriş. Email değişimi yok.

## Capabilities

### New Capabilities

- `user-profile`: Self-serve name güncelleme, profile-owned avatar (upload/process/store/read/delete), şifre değiştirme, panel profil sayfası ve hesap menüsü girişi.

### Modified Capabilities

- `panel-shell`: Account menü profil rotasına gidebilmeli; profil / şifre formları shared Zod şemalarıyla doğrulanmalı (login/register/admin edit ile aynı kural).

## Impact

- DB: `User.avatarUpdatedAt` (DateTime?, nullable); create-only migration; hard-reset (backfill yok).
- `@abinest/contracts`: profile update / change-password / avatar size şemaları; `publicUser`’a `avatarUpdatedAt`; gerekirse yeni error code’lar.
- `apps/api`: auth/profile uçları; storage + image-process entegrasyonu; Bruno; birim testleri. `STORAGE_ENABLED` kapalıyken avatar yazma/okuma yok.
- `apps/panel`: `/profile` view, route, UserMenu link, i18n; avatar preview via session-cookie image URL (`NAvatar` `:src`), not blob fetch.
- `files`, `image-process`, `admin-users`, oda mesajları / `PersonAvatar` davranış gereksinimleri değişmez (image-process yalnızca çağrılır).
- `design.md` upload/read/password akışını Mermaid ile gösterir; şema gerçeği delta spec’tedir.
