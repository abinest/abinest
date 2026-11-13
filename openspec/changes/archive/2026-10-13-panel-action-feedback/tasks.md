# Tasks

## 1. Ortak metin ve kural

- [x] 1.1 `useErrorToast` dosyasını `useErrorMessage` yap. `show`, `useMessage` ve `h` kalksın; `messageFor` kalsın. `LoginView`, `RegisterView`, `UserMenu` dışındaki mevcut çağıranlar (`ProjectsListView`, `ProjectDetailView`, `ProjectCreateView`, `UsersListView`, `UserDetailView`) yeni adı içe aktarsın. `apps/panel/src` içinde `useErrorToast` ve `message.error` kalmadığını doğrula.
- [x] 1.2 `en.ts` ve `tr.ts` içine `auth.signedIn`, `auth.signedUp`, `auth.signedOut`, `projects.created`, `projects.saved`, `projects.deleted` ve `users.saved` anahtarlarını ekle. İki dosyada da yedi anahtarın durduğunu doğrula.
- [x] 1.3 `.cursor/rules/panel.mdc` UI bölümüne yazma geri bildirimi ilkesini ekle: kontrol meşgul hali, hata sayfa akışında `NText` ve `errors.<code>`, başarı `useMessage().success` ve işlemi adlandıran i18n anahtarı. Okuma, alan doğrulaması, tema ve dil başarı mesajı üretmesin. Yeni composable olmasın. Dosyada bu üçünün durduğunu doğrula.

## 2. Oturum yazmaları

- [x] 2.1 `LoginView` gönderim hatasını form akışında `NText type="error"` ile göstersin, metin `messageFor` olsun, yeni deneme ve başarıda temizlensin. Başarıda `useMessage().success(t("auth.signedIn"))` çağrılsın. Buton `:loading` kalsın. Şablonda yüzen hata kalmadığını ve başarı çağrısının durduğunu doğrula.
- [x] 2.2 `RegisterView` aynı hata düzenini kullansın ve başarıda `auth.signedUp` göstersin. Buton `:loading` kalsın. Şablonda yüzen hata kalmadığını ve başarı çağrısının durduğunu doğrula.
- [x] 2.3 `UserMenu` çıkış sürerken hesap butonunu `:loading` yapsın. `logout()` döndükten sonra `auth.signedOut` başarı mesajını göstersin. `auth.store` çıkış hatasını yutmaya devam etsin ve `useMessage` çağırmasın. Butonun meşgul hali, başarı çağrısı ve store'daki `catch` durduğunu doğrula.

## 3. Proje ve kullanıcı yazmaları

- [x] 3.1 `ProjectCreateView` hatayı form akışında `NText` ile göstersin, yeni deneme ve başarıda temizlesin. Başarıda, detay rotasına gitmeden `projects.created` göstersin. Buton `:loading` kalsın. Hata metninin ve başarı çağrısının durduğunu doğrula.
- [x] 3.2 `ProjectDetailView` güncelleme ve silme için ayrı hata ref'i tutsun. Her hata kendi kontrolünün yanında `NText` olsun. Başarıda ilgili ref temizlensin ve `projects.saved` veya `projects.deleted` gösterilsin. Ad değişince yeni slug'a gidiş ve silme sonrası listeye dönüş kalsın. İki ref'in ve iki başarı anahtarının durduğunu doğrula.
- [x] 3.3 `UserDetailView` güncelleme hatasını form akışında `NText` ile göstersin, yeni deneme ve başarıda temizlesin. Başarıda `users.saved` göstersin. Buton `:loading` kalsın. Okuma hatasının mevcut `NText` düzeni kalsın. Yazma hatası metninin ve başarı çağrısının durduğunu doğrula.

## 4. Doğrulama

- [ ] 4.1 `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula. Giriş hatası, proje kaydı, proje oluşturma, proje silme ve kullanıcı kaydında butonun meşgul olduğunu, hatanın sayfada kaldığını ve başarının kısa onay olarak göründüğünü tarayıcıda doğrula.
