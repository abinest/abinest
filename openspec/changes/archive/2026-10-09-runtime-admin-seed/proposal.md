# Proposal

## Why

İlk kurulumda veritabanı boşken panele girecek bir platform operatörü yok. Kayıt her zaman `USER` oluşturuyor; `ADMIN` rolünü elle vermenin yolu yok. Uygulama ayağa kalkarken, hiç kullanıcı yoksa sistem adminini kendisi oluşturmalı.

## What Changes

- API açılışında çalışan, sonradan adım eklenebilir bir runtime seed servisi eklenir.
- İlk adım: `users` tablosu boşsa `ADMIN` rolünde bir kullanıcı oluşturur. Şifre argon2 ile hash'lenir ve loglanmaz.
- Kimlik `ADMIN_EMAIL` ve `ADMIN_PASSWORD` env değişkenlerinden okunur. Veritabanı boşken bu değerler yoksa veya geçersizse açılış durur.
- Tabloda en az bir kullanıcı varsa admin adımı hiçbir şey yazmaz. Mevcut kullanıcılar ve public register akışı değişmez.
- Yeni HTTP endpoint yok.

## Capabilities

### New Capabilities

- `runtime-seed`: Açılışta çalışan sıralı seed adımları ve boş veritabanında sistem admininin oluşturulması.

### Modified Capabilities

- Yok. Ana spec envanteri boş.

## Impact

- `apps/api`: yeni seed modülü, `AppModule` kaydı, `env.schema.ts`, `AppConfigService`, `.env.example`.
- Prisma şeması ve migration gerekmez. `UserRole.ADMIN` zaten var.
- `@abinest/contracts`, panel ve Bruno koleksiyonu değişmez.
- `db:seed` script'i bu değişiklikle bağlanmaz; runtime seed Prisma CLI seed'inden ayrıdır.
