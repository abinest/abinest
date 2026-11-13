# Proposal

## Why

Sistem admini panele girebiliyor ama kullanıcıları göremiyor ve rollerini değiştiremiyor. Kayıt her zaman `USER` oluşturur; `ADMIN` vermenin ve geri almanın HTTP yolu yok. Operatörün hesapları listeleyip isim ve rol güncelleyebilmesi gerekir. Son admin düşürülürse platform kilitlenir.

## What Changes

- Yalnızca `ADMIN` için kullanıcı listesi, tek kayıt ve isim/rol güncelleme uçları eklenir. Yanıtlar şifre hash'i içermez.
- Rol `ADMIN` iken `USER` yapılacak güncelleme, işlemden sonra en az bir `ADMIN` kalmıyorsa `409` ve `USER_LAST_ADMIN` döner. İsim değişikliği ve `ADMIN` yükseltmesi bu kurala takılmaz. Kendini düşürmek, başka bir admin varken serbesttir.
- Panelde admin'e özel kullanıcı listesi ve detay/düzenleme ekranı eklenir. Menü ve route yalnızca `ADMIN` için görünür.
- Askıya alma, silme, admin tarafından kullanıcı oluşturma, e-posta veya şifre değiştirme ve oturum iptali bu değişikliğin dışındadır. Prisma şeması değişmez.

## Capabilities

### New Capabilities

- `admin-users`: Platform admininin kullanıcıları listelemesi, görmesi ve isim ile rolünü güncellemesi; son adminin düşürülmesinin reddi.

### Modified Capabilities

- Yok. `runtime-seed` açılışta ilk admini oluşturur; kullanıcı yönetimi gereksinimleri değişmez.

## Impact

- `@abinest/contracts`: admin kullanıcı liste/güncelleme şemaları ve `USER_LAST_ADMIN` hata kodu (`409`).
- `apps/api`: yeni users modülü (`GET /api/v1/users`, `GET /api/v1/users/:id`, `PATCH /api/v1/users/:id`), `@Roles("ADMIN")`, Bruno koleksiyonu.
- `apps/panel`: kullanıcı listesi ve detay view'ları, rol bazlı menü ve route guard, `en` / `tr` hata metni.
- Auth register, login ve `GET /auth/me` değişmez. Access token'daki rol, yenileme veya süre dolana kadar eski kalır; refresh zaten rolü veritabanından okur.
