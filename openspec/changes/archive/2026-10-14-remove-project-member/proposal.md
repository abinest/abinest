# Proposal

## Why

Katılım linki üyeyi projeye alıyor, üye ekranı rol değiştirmeye izin veriyor, fakat yanlışlıkla katılan veya artık çalışmayacak kişiyi çıkarmak için proje silmekten başka yol yok. Yönetici, rolü `MEMBER` olan kişiyi projeden çıkarabilmeli. Başka bir yöneticiyi çıkarmak ayrı bir kapı olmamalı: önce rol `MEMBER` yapılır, sonra çıkarılır.

## What Changes

- Üyelik rolü `ADMIN` olan kişi, aynı projedeki rolü `MEMBER` olan bir üyeliği siler. Silinen kişi proje listesinde o projeyi görmez ve slug ile açamaz.
- Rolü `ADMIN` olan bir üyelik bu işlemle silinmez. Çağrı `409` ve `PROJECT_ADMIN_NOT_REMOVABLE` döner, üyelik durur. Son yöneticinin `MEMBER` yapılamaması (`PROJECT_LAST_ADMIN`) aynı kalır.
- Üye (`MEMBER`) kimseyi çıkaramaz. Platform admini, katılmadığı projede çıkaramaz. Kişinin kendini çıkarması yoktur.
- Üyelik satırı silinir. O kişinin bu projedeki saat kayıtları, paylaşılan giriş başlıkları ve katılım tokenları durur. Çıkan kişiye veya yöneticilere bildirim yazılmaz.
- Aktif bir katılım tokenını kabul etmek, çıkan kişiyi yeniden `MEMBER` yapabilir. Eski saat kayıtları, üyelik geri gelince yine o kişinin haftasında okunur.
- Üye ekranında çıkarma, yalnızca rolü `MEMBER` olan satırda durur. Onay, meşgul kontrol, sayfa içi hata ve kısa başarı onayı mevcut panel yazma kuralına uyar.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `project-membership`: Üye silmeyi yasaklayan cümle daralır. Yönetici yalnızca `MEMBER` üyeliğini silebilir. `ADMIN` üyeliği silinmez. Saat kayıtları ve tokenlar bu silmeyle gitmez.
- `project-join-link`: Üye ekranı, rolü `MEMBER` olan satırda çıkarma sunar. `ADMIN` satırında bu aksiyon yoktur.

## Impact

- `@abinest/contracts`: `PROJECT_ADMIN_NOT_REMOVABLE` hata kodu. İstek gövdesi yok.
- `apps/api`: `DELETE /projects/:slug/members/:userId`, üyelik silme, Bruno isteği. Şema değişmez; migration yoktur.
- `apps/panel`: `/projects/:slug/members` satır aksiyonu, `en` / `tr` metinleri.
- `weekly-time-entry` hafta okuması üyelik süzgecinde kalır; bu change o spec'i değiştirmez. `panel-feedback`, `admin-users` ve `runtime-seed` aynı kalır.
