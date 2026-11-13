# Tasks

## 1. Metinler

- [x] 1.1 `en.ts` ve `tr.ts` içine hesap menüsü grup etiketlerini ekle: Hesap, Çalışma, Tercihler. Yönetim grubu mevcut `nav.admin` anahtarını kullansın. Profil, projeler, zaman, kullanıcılar ve çıkış mevcut anahtarlarda kalsın. İki dosyada aynı anahtarların durduğunu dosyaları karşılaştırarak doğrula.

## 2. Üst bar

- [x] 2.1 `AppLayout` `AppTopbar` basmasın ve `AppTopbar.vue` kullanımdan kalksın. Ana sütun flex kolon olsun; `NLayoutContent` kalan yüksekliği alsın. 1024 pikselin altında içeriğin üstünde tek dizin düğmesi dursun, `nav.directory` adını taşısın ve çekmeceyi açsın. Bu satır arama, zil, tema veya dil basmasın. Geniş ekranda düğme satırı render edilmesin. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.

## 3. Arama diyaloğu

- [x] 3.1 `useShellSearch` modül düzeyinde tek `open` durumu tutsun. Diyalog ve capture fazındaki `Cmd/Ctrl+K` dinleyicisi `AppLayout` içinde dursun. Kısayol işlendiğinde `preventDefault` çağrılsın. Hedef `input`, `textarea` veya `contenteditable` ise ve diyalog kapalıysa olay işlenmesin. Diyalog açıksa aynı kısayol onu kapatsın. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 3.2 `DirectorySearch` her zaman görünen kutuyu bıraksın. Dizin araç çubuğunda, arşivin yanında bir arama ikonu aynı `open` durumunu açsın. Diyalog başlıksız tek alan bassın, açılınca odağı alana versin, Escape ve maskeyle kapansın. Alana yazmak dizin sorgusunu, rotayı ve istekleri değiştirmesin. `AuthLayout` ve `JoinLayout` bu diyaloğu basmasın. Bunu `AppLayout` ve iki auth düzeninin şablonunu okuyarak doğrula.

## 4. Hesap menüsü

- [x] 4.1 `DirectoryFooter` sayfalar ve yönetim dropdown'larını basmasın; şerit genişliğinde tek `UserMenu` kalsın. Tetikleyici daire olmasın: avatar ve `NEllipsis` ile ad (ad yoksa e-posta). `avatarUpdatedAt` doluysa `authApi.avatarUrl("thumb", ...)` aynı origin `src` olsun; boşsa veya görsel hata verirse `PersonAvatar` baş harf bassın. Blob adres ve `Authorization` başlığı kullanılmasın. Menü yukarı açılsın. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 4.2 Menü e-posta ve rolü, sonra Hesap (profil), Çalışma (projeler, zaman), `ADMIN` için Yönetim (kullanıcılar), Tercihler (`ThemeToggle`, `LocaleSwitcher`) gruplarını bassın. Çıkış grupların altında, divider ile ayrı dursun. `USER` yönetim grubunu görmesin. Seçili rota ilgili satırda onay ikonu göstersin. Tema veya dil tıklaması menüyü kapatmasın ve rota değiştirmesin. Profil, projeler, zaman ve kullanıcılar bugünkü rotaları açsın ve `navigate` yayınlasın. Çıkış mevcut akışla oturumu kapatıp giriş ekranını açsın. `AuthLayout` ve `JoinLayout` tema ile dili kendi şablonlarında basmaya devam etsin. Bunu `UserMenu` seçenek listesini ve iki auth düzenini okuyarak doğrula.

## 5. Zil

- [x] 5.1 `NotificationBell` dizin araç çubuğunda, arşivin yanında dursun. Popover `bottom-start` açılsın. Sekme, rozet, sayfalama ve okundu işareti aynı kalsın. `AppTopbar` kalktığı için zil üst barda durmasın. Giriş ve katılım düzenleri zil basmasın. Bunu `AppDirectory` şablonunu ve iki auth düzenini okuyarak doğrula.

## 6. Doğrulama

- [x] 6.1 `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [ ] 6.2 Elle: geniş ekranda üst bar yoktur; araç çubuğunda arama ikonu, arşiv ve zil vardır; alt şerit avatar ve ad gösterir. Menüde gruplar vardır, `USER` kullanıcıları görmez, tema menüyü kapatmaz. Arama diyaloğu ikon ve `Cmd/Ctrl+K` ile açılır, yazmak rota değiştirmez. 1024 altında içerikte yalnız dizin düğmesi vardır, çekmece kapalıyken kısayol diyaloğu açar, menüden bir sayfa çekmeceyi kapatır.
