# Tasks

## 1. Admin ortam değişkenleri

- [x] 1.1 `env.schema.ts` içine `ADMIN_EMAIL` ve `ADMIN_PASSWORD` ekle: boş string `undefined`, ikisi de yoksa geçerli, biri set ise ikisi de zorunlu, e-posta geçerli ve şifre 8–128 karakter. `AppConfigService` üzerinden oku. `validateEnv` birim testinde bu dört durumu doğrula.
- [x] 1.2 `apps/api/.env.example` içine yer tutucu `ADMIN_EMAIL` ve `ADMIN_PASSWORD` satırlarını ekle. Dosyada iki anahtarın da göründüğünü doğrula; gerçek sır yazma.

## 2. Runtime seed

- [x] 2.1 `apps/api/src/seed/` altında adım sözleşmesi (`name`, `run`), sıralı diziyi çalıştıran `SeedService` (`onModuleInit`) ve `SeedModule` oluştur. Modülü `AppModule` import listesine ekle. İki sahte adımla birim testte birincinin yazmamasının ikincinin çalışmasını engellemediğini doğrula.
- [x] 2.2 Sistem admini adımını yaz: kullanıcı sayısı 0 ve kimlik geçerliyse `ADMIN`, küçük harf e-posta, argon2 hash, `emailVerified: true`, `name: null`. Sayı 0'dan büyükse yazma. Kimlik yokken sayı 0 ise açılışı düşür. Prisma `P2002` ve aynı e-posta artık varsa adım başarılı bitsin. Loga şifre yazma. Bu durumları `system-admin` birim testiyle doğrula; hash'i `argon2.verify` ile kontrol et.

## 3. Doğrulama

- [x] 3.1 `pnpm --filter @abinest/api test` ve `pnpm --filter @abinest/api typecheck` komutlarının geçtiğini doğrula.
