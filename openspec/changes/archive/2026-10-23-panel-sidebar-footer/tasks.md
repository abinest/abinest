# Tasks

## 1. Metinler

- [x] 1.1 `en.ts` ve `tr.ts` içine `nav.pages`, `nav.admin` ve `dashboard.setup` metinlerini ekle. Proje, workspace ve oda adımları, üye açıklaması ve rol etiketleri mevcut `users.roleAdmin` / `users.roleUser` anahtarlarını kullansın. İki dosyada aynı anahtarların durduğunu doğrula.

## 2. Dizin alt şeridi

- [x] 2.1 `DirectoryFooter` ekle ve `AppDirectory` içinde `AppNav` yerine bas. Sayfalar menüsü `/projects` ve `/time` açsın, yönetim menüsü `/users` açsın, `USER` yönetim ikonunu görmesin. Seçili rota ilgili ikonu `primary` yapsın. Menüler yukarı açılsın ve biri açılınca diğeri kapansın. Panel, Projeler, Zaman kaydı ve Kullanıcılar satırları ağacın altında durmasın. `AppNav` kullanımdan kalksın. `pnpm --filter @app/panel typecheck` geçtiğini doğrula.
- [x] 2.2 `UserMenu` tetikleyicisini `PersonAvatar` yap. Menüde e-posta satırı, platform rolü ve çıkış kalsın. Çıkış oturumu kapatıp giriş ekranını açsın. `AppTopbar` hesap menüsünü basmasın. Üst barda arama, dil, tema ve bildirim kalsın. `pnpm --filter @app/panel typecheck` geçtiğini doğrula.
- [x] 2.3 Footer'dan bir hedef seçilince `AppDirectory` `navigate` yayınlasın. Dar çekmece bu olayla kapansın. Footer, kayan ağacın dışında kalsın. Bunu `AppLayout` çekmece kapatma akışının footer seçimine bağlı olduğunu okuyarak doğrula.

## 3. Panel inişi

- [x] 3.1 İlk aktif workspace odasını ve kurulum adımını dizin nesnesinden türeten saf fonksiyonları ekle. Yürüyüş arşivli, özel ve grup odaları atlasın. Adım, proje yoksa `project`, yönetilebilir proje workspace'sizse `workspace`, workspace varsa `room`, hiç üyelik admini yoksa `member` olsun. Fonksiyonların bu dört sonucu ayırdığını dosyadaki dallanmadan doğrula.
- [x] 3.2 `DashboardView` dizin sorgusu beklerken yükleme, hata verince yerelleştirilmiş hata bassın. Aktif oda varsa `router.replace` ile `/rooms/:roomId` açsın. Karşılama kartını basmasın. `/projects` ve `/time` bu view'i açmadığı için yönlendirme orada çalışmasın. `router.beforeEach` panel dönüşleri aynı kalsın. `pnpm --filter @app/panel typecheck` geçtiğini doğrula.
- [x] 3.3 Rehberde sıradaki adımın formunu bas. Proje oluşturma panel rotasında kalsın ve dizin ile proje sorgularını geçersiz kılsın. Workspace oluşturma oda adımına geçsin. Oda oluşturma dönen `id` ile odayı açsın. Boş ad istek atmasın. Hata adımda kalsın. Gönder düğmesi yazma bitene kadar meşgul olsun. Üye adımı form basmasın. `ProjectCreateView` proje detayına gitmeye devam etsin. `pnpm --filter @app/panel typecheck` geçtiğini doğrula.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @app/panel typecheck` geçtiğini doğrula.
- [ ] 4.2 Elle: `USER` hesapta yönetim ikonu yoktur, Zaman kaydı sayfalar menüsünden açılır, hesap menüsü alt şerittedir ve üst barda değildir. Aktif workspace odası olan hesap `/` açınca o odaya gider. Projesi olmayan hesap proje formunu görür. Yalnız `MEMBER` olduğu boş projede form görmez.
