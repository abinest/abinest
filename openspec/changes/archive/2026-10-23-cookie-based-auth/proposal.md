# Proposal

## Why

Panel oturumu JWT access + refresh token’ları `localStorage`’da tutuyor ve Bearer header ile gönderiyor. XSS token’ı okuyabilir; sunucu tarafında oturumu anında iptal etmek family/rotation’a bağlı. Credential HttpOnly cookie’de durmalı, kimlik her istekte sunucu session kaydından doğrulanmalı, JS token görmemeli ve CSRF kapanmalı.

## What Changes

- **BREAKING:** Access JWT ve `RefreshToken` (hash, family, rotation) kalkar. Kimlik tek opaque session id’dir; değer yalnız `sid` HttpOnly cookie’de durur, sunucu SHA-256 hash’i Postgres `Session` satırında tutar.
- Prisma: `Session` modeli eklenir; `RefreshToken` ve `refresh_tokens` drop edilir; `User.refreshTokens` yerine `User.sessions`. Delta spec her kolon, indeks, cascade, migration ve backfill yokluğunu sayar. Create-only migration; local hard-reset. Mevcut refresh token’lar geçersizdir — herkes yeniden login olur.
- **BREAKING:** Login/register/refresh JSON gövdesinden `accessToken` / `refreshToken` çıkar. `POST /auth/refresh` kalkar. Logout ve change-password gövdesinden `refreshToken` kalkar.
- **BREAKING:** Panel ve Socket.IO kimliği `sid` cookie + `Session` kaydından gelir. `Authorization: Bearer` ve `socket.auth.token` kalkar. JS hiçbir storage’de auth token saklamaz.
- Session ömrü: absolute `SESSION_TTL_DAYS` (default 7), idle `SESSION_IDLE_HOURS` (default 12). Authenticated istek idle süreyi kaydırır; `createdAt + absolute` aşılmaz. Süresi dolmuş veya revoke edilmiş session 401 verir, cookie temizlenir.
- Logout mevcut session’ı revoke eder. Şifre değişimi diğer session’ları revoke eder, mevcut `sid` kalır.
- CSRF: production origin allowlist; mutating isteklerde signed double-submit (`csrf` okunabilir) + `X-CSRF-Token`.
- Same-origin (Vite / nginx proxy). Split domain / `SameSite=None` dışarıda.
- `design.md` login / session lookup / CSRF / socket akışını Mermaid ile gösterir. Şema gerçeği delta spec’tedir.

## Capabilities

### New Capabilities

- `auth-session`: Postgres `Session` şeması, `sid` cookie, CSRF, production CORS, login/logout/hydrate, idle/absolute ömür, panel’in token’sız oturumu.

### Modified Capabilities

- `panel-shell`: Oturum `/auth/me` sonucudur; 401 login’e gider (silent refresh yok); çıkış session cookie’yi kapatır.
- `realtime-room-events`: Bağlantı kimliği `sid` session kaydından; client token göndermez.
- `user-profile`: Şifre değişimi mevcut session’ı tutar, diğerlerini revoke eder; body’de `refreshToken` yoktur. Avatar cookie credential ile yüklenir.

## Impact

- DB: `Session` add + `RefreshToken` drop; create-only migration; backfill yok. Delta spec her şema değişikliğini saymak zorundadır.
- `@abinest/contracts`: `authSession` yalnız `{ user }`; refresh sözleşmesi kalkar; change-password’dan `refreshToken` kalkar.
- `apps/api`: `SessionService`, cookie `sid`/`csrf`, CSRF guard, session guard (JWT strategy yerine), production `CORS_ORIGINS`, Socket.IO session cookie, Bruno cookie jar. `TokenService` issue/rotate kalkar.
- `apps/panel`: token’sız store; `withCredentials`; 401 → login; socket cookie.
- `files` / `admin-users` iş kuralları değişmez; kimlik session’dan gelir.
