# Proposal

## Why

Proje üyeliği yalnızca oluşturan kişide duruyor. Ürün, başkasının projeye katılmasını anlatıyor; e-posta daveti ve bildirim kutusu bu dilimin dışında. Üyelik `ADMIN` olan kişi süreli bir katılım linki üretir, linki kendisi iletir ve link ile katılan kişi `MEMBER` olur.

## What Changes

- Üyelik rolü `ADMIN` olan kişi, proje için bir veya daha fazla katılım tokenı üretir. Süre oluşturma anında seçilir: süresiz, 30 gün, 7 gün, 1 gün veya 1 saat. Ham token saklanır ve aynı admin daha sonra linki tekrar görür.
- Aynı token, kapatılana veya süresi dolana kadar birden fazla kişiyi üye yapar. Kapatmak kaydı silmez. Süresi dolmuş veya kapatılmış token yeni üyelik açmaz.
- Giriş yapmış kullanıcı, katıl yazısıyla geçerli token üzerinden `MEMBER` olur. Adresi açmak üyelik yazmaz. Zaten üye olan kişi yeniden üye olmaz. Oturum yoksa kişi giriş veya kayıt sonrası aynı sayfaya döner.
- Başarılı katılım, projedeki her `ADMIN` için `in_app` bildirim satırı yazar. Katılan kişiye satır açılmaz. Bildirim modülü kapalıysa veya kuyruk yazamazsa üyelik durur. Panelde bildirim kutusu yoktur.
- Proje listesinde, çağıranın rolü `ADMIN` ise aksiyon kolonu üye ekranına gider. `MEMBER` bu ekranı ve token işlemlerini görmez. E-posta, üye çıkarma ve rol değiştirme yoktur.

## Capabilities

### New Capabilities

- `project-join-link`: Üyelik admininin süreli katılım tokenı üretmesi, listelemesi ve kapatması; giriş yapmış kullanıcının token ile `MEMBER` olması; katılımın adminlere in-app bildirim satırı yazması.

### Modified Capabilities

- `project-membership`: Oluşturanın ilk ve tek `ADMIN` olması durur. `MEMBER` atamasını yasaklayan cümle daralır: katılım linkinin kabulü `MEMBER` üyeliği açabilir. Doğrudan rol atama, üye çıkarma ve rol değiştirme yoktur. Platform admini, üye değilse token yönetemez.

## Impact

- `@abinest/contracts`: katılım tokenı şeması, süre seçenekleri, oluşturma ve kabul gövdeleri, katılım hata kodları.
- `apps/api`: Prisma katılım tokenı, projects (veya join) modülünde üretme, listeleme, kapatma ve kabul, üyelik yazımı, `NotificationService.notify` ile `in_app` satırı, Bruno koleksiyonu. Migration yalnızca create-only script ile üretilir.
- `apps/panel`: `/projects/:slug/members` ve `/join/:token`, liste aksiyon kolonu, `en` / `tr` metinleri. Yazma geri bildirimi mevcut panel kuralına uyar. Bildirim listesi ekranı eklenmez.
- `project-membership` oluşturma, slug, liste, okuma, güncelleme ve silme davranışı değişmez. `weekly-time-entry`, `admin-users`, `panel-feedback` ve `runtime-seed` bu davranışı kapsamaz.
