# Design

## Context

Bugün `JwtStrategy` Bearer JWT okur; `TokenService` access JWT + hash’li refresh (family/rotation) üretir; panel ikisini `localStorage`’da tutar. Redis auth için yok; bildirim Redis’i opt-in. Vite/nginx `/api` + `/socket.io` aynı origin. Şema alanları `specs/auth-session/spec.md`. Motivasyon: proposal.md.

## Goals / Non-Goals

**Goals:**

- Her istekte `sid` → `Session` lookup; logout/şifre diğer cihazları anında düşürsün.
- Panel ve Socket.IO cookie-only; CSRF + production CORS allowlist.

**Non-Goals:**

- JWT access cookie, refresh rotation, `POST /auth/refresh`.
- Redis/session store, split domain / `SameSite=None`.
- Cihaz listesi UI, `__Host-` prefix.

## Decisions

### Opaque session, JWT değil

`SessionService` raw id üretir (`randomBytes` base64url), SHA-256 hash’i yazar, cookie’ye raw koyar. Guard her korumalı istekte hash lookup + `revokedAt` / `expiresAt` / `idleExpiresAt` kontrolü, sonra idle kaydırır. `JwtStrategy` / `issueTokens` / `rotate` kalkar. `JwtModule` request path’ten çıkar (başka imza gerekmezse paket de düşer).

Alternatif (JWT cookie + RefreshToken): revoke anında olmaz, silent refresh kalır. Alternatif (Redis session): yeni altyapı; tek node Postgres yeterli.

### Cookie seti

| Cookie | Değer | HttpOnly | SameSite | Path | Secure |
|---|---|---|---|---|---|
| `sid` | opaque session id | evet | Lax | `/` | production veya HTTPS |
| `csrf` | imzalı rastgele | hayır | Lax | `/` | production veya HTTPS |

`Domain` yok. Nginx arkasında `trust proxy` — `X-Forwarded-Proto` `Secure` kararını bozmasın.

### Ömür

`SESSION_TTL_DAYS` default 7 → `expiresAt`. `SESSION_IDLE_HOURS` default 12 → `idleExpiresAt`. Slide: `min(now + idle, expiresAt)`. İkisi de geçmişse 401 ve `sid` clear. `POST /auth/refresh` yok; panel 401 → login.

### CSRF ve CORS

Önceki kararla aynı: `GET /auth/csrf`, HMAC (`JWT_ACCESS_SECRET` veya yeni `CSRF_SECRET` gerekmez — mevcut secret), mutating’de Origin + `X-CSRF-Token`. Production’da boş `CORS_ORIGINS` boot fail.

### Şema uygulaması

Create-only `replace_refresh_with_sessions` (veya eşdeğer ad). SQL elle yazılmaz. Backfill yok. Dev/local hard reset. Şema gerçeği spec’te.

### Panel / Socket / Bruno

`withCredentials`, CSRF header, `Authorization` yok. Store: `user` + `sessionReady`. Boot eski `abitrack.accessToken` / `refreshToken` siler. Socket handshake `sid` cookie; `auth.token` yok sayılır. Bruno cookie jar; `refresh.bru` silinir.

```mermaid
sequenceDiagram
  participant Panel
  participant Browser
  participant API
  participant DB

  Panel->>API: GET /auth/csrf
  API-->>Browser: Set-Cookie csrf
  API-->>Panel: 204

  Panel->>API: POST /auth/login Origin + X-CSRF-Token
  API->>DB: insert Session tokenHash
  API-->>Browser: Set-Cookie sid HttpOnly Lax, csrf
  API-->>Panel: 200 { user }

  Panel->>API: GET /auth/me sid cookie
  API->>DB: find Session by hash, slide idleExpiresAt
  API-->>Panel: 200 public user

  Panel->>API: PATCH /auth/me Origin + X-CSRF-Token + sid
  API->>DB: validate Session then update User
  API-->>Panel: 200 public user

  Note over Panel,API: expired or revoked sid
  Panel->>API: GET /auth/me
  API-->>Browser: clear sid
  API-->>Panel: 401
  Panel->>Panel: login route

  Panel->>API: Socket.IO handshake cookie sid
  API->>DB: Session lookup
  API-->>Panel: connected as session user
```

## Risks / Trade-offs

- [Her istekte DB lookup] → `tokenHash` unique + `userId`/`expiresAt` index; ölçek gerekirse sonra Redis.
- [Idle 12 saat] → uzun açık tab sessizce düşer; 401 → login, refresh yok.
- [Breaking drop] → Eski refresh satırları ve Bearer client kırılır; aynı release’de panel + Bruno.
- [Same-origin kilit] → Absolute `API_BASE_URL` başka origin’e cookie göndermez.

## Migration Plan

Create-only migration `Session` add + `RefreshToken` drop. Backfill yok; herkes yeniden login. Geri alma: migration’ı uygulamamak / `RefreshToken` + JWT yoluna dönmek (ayrı change). Eski localStorage anahtarları panel boot’ta silinir.

## Open Questions

Yok.
