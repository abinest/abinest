# Proposal

## Why

Giriş yapmış kabukta üst bar, dizinin üstündeki araçlar ve alttaki üç ayrı menü aynı işi paylaşıyor. Arama görünür bir kutu olarak duruyor ama bir şey aramıyor; hesap, sayfalar ve yönetim ise ayrı ikonlar. Kabuğu tek bir dizin sütununa indirmek, gezinmeyi ve tercihleri tek menüde toplar.

## What Changes

- **BREAKING** Giriş yapmış kabukta üst bar kalkar. Arama alanı, dil, tema ve zil o barda durmaz. İçerik çerçevesi sayfanın üstünden başlar.
- Zil, dizinin üstündeki araç çubuğuna, arşiv düğmesinin yanına iner. Okunmamış / okunmuş sekmeleri, rozet ve işaretleme davranışı aynı kalır. Giriş ve katılım ekranlarında zil yoktur. Dar ekranda zil, dizinle birlikte çekmecenin içindedir.
- Alt şeritteki sayfalar ikonu, yönetim ikonu ve yalnız avatar olan hesap düğmesi tek bir hesap tetikleyicisinde birleşir. Tetikleyici şerit genişliğindedir: avatar ve görünen ad (ad varsa ad, yoksa e-posta). Ad sığmazsa kırpılır. Tıklayınca menü yukarı açılır.
- Menü gruplanır: Hesap (profil), Çalışma (projeler, zaman), Yönetim (kullanıcılar, yalnız platform rolü `ADMIN`), Tercihler (tema ve dil). Çıkış grubun dışında, menünün altında kalır. `USER` yönetim grubunu görmez. Panel rotası menüde yer almaz.
- Tema ve dil, giriş yapmış kabukta bu Tercihler grubundadır. Değiştirmek menüyü kapatmaz ve rota değiştirmez. Giriş, kayıt ve katılım ekranlarındaki tema ve dil yerinde, menünün dışında kalır.
- Avatar, `avatarUpdatedAt` doluysa `GET /auth/me/avatar` üzerinden aynı origin görselidir; boşsa mevcut baş harf avatarıdır. Blob adres veya `Authorization` başlığı kullanılmaz.
- Arama, aynı araç çubuğunda bir ikon olur. İkon veya `Cmd/Ctrl+K` ortada bir diyalog açar. Diyaloğun alanı bugünkü kutu gibi durur: yazmak dizini süzmez, rota değiştirmez, istek atmaz. Sonuç listesi yoktur. Kısayol, çekmece kapalıyken de kabuktan çalışır. Odak yazılabilir bir alandayken kısayol diyaloğu açmaz; diyalog zaten açıksa kısayol onu kapatır.
- 1024 pikselin altında dizini açan tek kontrol, içerik çerçevesinin sol kenarındadır. Bu bir bar değildir; arama, zil, tema veya dil taşımaz. Oda veya menüden bir sayfa seçmek çekmeceyi kapatır. Düzenleme modunda workspace odası seçmek çekmeceyi açık bırakır.
- Veritabanı, API ve sözleşme değişmez.

`design.md` kabuğun sütunlarını, menü gruplarını ve arama diyaloğunun nerede durduğunu bir Mermaid diyagramıyla gösterir.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `panel-directory-shell`: Üst bar kalkar. Arama ikonla açılan boş bir diyalog olur. Alt şeritteki ikon menüler, avatar ve ad gösteren tek bir gruplu hesap menüsünde birleşir. Dar ekranda dizin, içerik çerçevesindeki tek düğmeden açılır.
- `panel-shell`: Giriş yapmış kullanıcı tema ve dili hesap menüsünün içinde görür. Kabukta üst bar yoktur. 1024 pikselin altındaki gezinme, içerik çerçevesinin sol kenarından açılır. Giriş ekranlarındaki tema ve dil değişmez.
- `notification-inbox`: Zil, tema ile hesap menüsünün arasından çıkıp dizin araç çubuğuna yerleşir. Liste, sekme, rozet ve işaretleme kuralları değişmez.

## Impact

- `apps/panel` kabuğu: `AppLayout`, `AppTopbar`, `AppDirectory`, `DirectorySearch`, `DirectoryFooter`, `UserMenu`, `NotificationBell`, `en.ts`, `tr.ts`.
- Giriş ve katılım düzenleri (`AuthLayout`, `JoinLayout`) tema ve dil düğmelerini kendileri basmaya devam eder.
- Yeni API, bağımlılık veya kalıcı veri yoktur. Profil sayfası, çıkış ve bildirim uçları aynı kalır.
