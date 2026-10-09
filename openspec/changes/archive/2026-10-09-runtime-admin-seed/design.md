# Design

## Context

`User.role` zaten `USER | ADMIN`. `AuthService.register` rol vermez; yeni satır varsayılan `USER` olur ve şifreyi argon2 ile hash'ler. `apps/api/package.json` içinde `db:seed` script'i var, `prisma.config.ts` bir seed bağlamıyor. Env tek yerde Zod ile parse edilir (`env.schema.ts`) ve `AppConfigService` üzerinden okunur. `PrismaModule` globaldir ve `onModuleInit` içinde bağlanır. Bkz. proposal.md.

## Goals / Non-Goals

**Goals:**

- Açılışta, trafik kabul edilmeden önce sıralı seed adımları çalışsın.
- İlk adım, kullanıcı tablosu boşsa tek bir `ADMIN` oluştursun.
- Yeni bir adım, mevcut adımları değiştirmeden listeye eklenebilsin.

**Non-Goals:**

- Prisma CLI seed, demo veri veya `db:seed` script'ini bağlamak.
- `AuthService.register` üzerinden admin oluşturmak veya token üretmek.
- `ADMIN_NAME` gibi ek env değişkenleri.
- Şema veya migration değişikliği.

## Decisions

### Runtime seed, Prisma CLI değil

Seed, Nest yaşam döngüsünde çalışır. `SeedModule` `AppModule` içine import edilir. `SeedService`, `PrismaService`'e bağımlı olduğu için Prisma `$connect` bittikten sonra `onModuleInit` çalışır; bu da `listen`'dan öncedir.

Alternatif: `prisma db seed`. Ayrı bir komut, açılışta çalışmaz ve "ilk boot, boş tablo" kuralını taşımaz.

### Sıralı adım listesi

Her adım `name` ve `run()` taşır. `SeedModule`, adımları sıralı bir dizi olarak kurar ve `SeedService`'e verir. Yeni adım yeni bir provider ve dizide bir satırdır. Adım kendi idempotency kuralını bilir; runner yalnızca sırayı uygular ve hatayı yukarı bırakır.

Alternatif: her açılışta yansıma ile tarama. Sıra belirsiz kalır.

### Admin kimliği env'den, koşullu zorunlu

`ADMIN_EMAIL` ve `ADMIN_PASSWORD` şemada opsiyoneldir (boş string `undefined`). İkisi de yoksa parse başarılıdır. Biri set ise ikisi de gerekir: e-posta `z.email()`, şifre `min(8).max(128)` — register ile aynı sınır. Geçersiz veya yarım konfigürasyon Zod'da açılışı keser.

Kullanıcı sayısı sıfırken ikisi de yoksa admin adımı açılışı bir hatayla keser. Tabloda kullanıcı varken unset env admin adımını atlatır.

Değerler `AppConfigService` üzerinden okunur. `process.env` seed içinde kullanılmaz.

### Doğrudan Prisma yazımı

Admin adımı `prisma.user.create` çağırır. E-posta `toLowerCase()` edilir. `role` açıkça `ADMIN` olur. `emailVerified` true yazılır; login bugün bu alana bakmıyor, sonraki bir doğrulama kapısı tek operatörü kilitlemesin diye. `name` null kalır; ayrı bir env istenmedi.

`argon2.hash` auth servisindeki çağrıyla aynı kütüphanedir. `register` token üretir ve rolü `USER` bırakır, bu yüzden yeniden kullanılmaz.

Oluşturma logu e-postayı içerir, şifreyi içermez.

### Eşzamanlı açılış

İki süreç aynı e-posta ile insert ederse unique kısıt biri için hata döner (Prisma `P2002`). O hata, bu e-postayla bir kullanıcı artık varsa yutulur ve adım başarılı biter. Başka bir unique ihlali veya hata sonrası satır yoksa hata açılışı düşürür.

## Risks / Trade-offs

- [Boş tablo kuralı, tüm kullanıcılar silinince sonraki açılışta admini yeniden oluşturur] → Bilinçli. Mevcut satır varken adım yazmaz.
- [İki süreç farklı `ADMIN_EMAIL` ile boş tabloya bakarsa iki admin oluşur] → Aynı ortam değişkeni beklenir. Spec aynı e-postayı tek satıra indirger.
- [Sayım ile insert arasında başka bir e-posta ile kullanıcı girerse admin yine oluşabilir] → Seed trafik öncesinde çalışır. Kabul edilen pencere dardır.
- [Admin şifresi env'de durur] → Loglanmaz. `.env.example` yer tutucu kullanır, gerçek değer commit edilmez.

## Migration Plan

1. Boş bir veritabanına ilk kez çıkmadan `ADMIN_EMAIL` ve `ADMIN_PASSWORD` tanımlanır.
2. Dolu veritabanında değişkenler opsiyoneldir; açılış admin eklemez.
3. Geri alma: seed modülünü çıkarmak yeter. Oluşmuş admin satırı kalır; şema değişmediği için migration geri alınması gerekmez.
