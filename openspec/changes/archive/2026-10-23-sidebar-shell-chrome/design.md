# Design

## Context

Giriş yapmış kabuk `AppLayout` içindedir. Geniş ekranda `NLayoutSider` `AppDirectory` basar; 1024 pikselin altında aynı sütun `NDrawer` içindedir. `AppDirectory` uygulama adını, arşiv düğmeli araç çubuğunu, kayan `DirectoryTree` ve `DirectoryFooter` basar. `DirectoryFooter` iki ikon menüsü ve yuvarlak `UserMenu` tutar. `AppTopbar` `NLayoutHeader` olarak arama kutusunu (`DirectorySearch`), `LocaleSwitcher`, `ThemeToggle` ve `NotificationBell` basar. Dar ekranda dizin düğmesi de bu bardadır. `DirectorySearch` yerel bir metin tutar ve istek atmaz. Avatar adresi `authApi.avatarUrl` ile kurulur; profil sayfası bunu `sm` boyunda kullanır. Baş harf `PersonAvatar` içindedir. Motivasyon `proposal.md` içindedir. Davranış `specs/` altındaki delta dosyalarındadır.

## Goals / Non-Goals

**Goals:**

- Üst barı kaldırıp içeriği çerçevenin üstünden başlatmak.
- Arama diyaloğunu ve kısayolu, dizin çekmecesi kapalıyken de ayakta tutmak.
- Tema ve dil kontrollerini hesap menüsünün içinde, mevcut bileşenleriyle bırakmak.
- Bildirim listesinin veri akışını yerinde bırakıp yalnız tetikleyicinin yerini değiştirmek.

**Non-Goals:**

- Dizin, oda, kullanıcı veya mesaj araması. Diyalog sonuç basmaz.
- Bahsetme kutusunu araç çubuğuna taşımak.
- Ayarlar sayfası.
- Giriş ve katılım düzenlerindeki tema ve dilin yerini değiştirmek.
- Oda mesajlarındaki baş harf avatarlarını fotoğrafla değiştirmek.
- API, sözleşme veya veritabanı.

## Decisions

### Kabuk iki sütun kalır, üst bar kalkar

`AppLayout` `AppTopbar` basmaz. `AppTopbar.vue` kullanımdan kalkar. Ana sütun `height: 100%` flex kolondur. `NLayoutContent` kalan yüksekliği alır. Geniş ekranda bu sütunun tek çocuğu içeriktir. 1024 pikselin altında, içeriğin üstünde tek bir `NButton` durur: `MenuIcon`, erişilebilir adı `nav.directory`. Bu satır `NLayoutHeader` değildir ve başka kontrol taşımaz. Oda seçimi ve hesap menüsünden gidiş bugünkü `navigate` olayıyla çekmeceyi kapatır.

```mermaid
flowchart TD
  layout[AppLayout]
  layout --> sider[Dizin sutunu]
  layout --> frame[Icerik cercevesi]
  layout --> search[useShellSearch]
  sider --> toolbar[Arac cubugu]
  sider --> tree[DirectoryTree]
  sider --> footer[DirectoryFooter]
  toolbar --> archive[Arsiv]
  toolbar --> searchIcon[Arama ikonu]
  footer --> bell[NotificationBell]
  searchIcon --> search
  search --> dialog[Arama diyaloğu]
  keys[Cmd veya Ctrl K] --> search
  footer --> menu[UserMenu]
  menu --> account[Hesap: Profil]
  menu --> work[Calisma: Projeler ve Zaman]
  menu --> admin[Yonetim: Kullanicilar]
  menu --> prefs[Tercihler: tema ve dil]
  menu --> signOut[Cikis]
  frame --> opener[Dizin dugmesi 1024 altinda]
  opener --> drawer[Sol cekmece]
  frame --> route[RouterView]
```

Alternatif: dar ekranda ince bir bar bırakmak. Atlandı. Spec içerik çerçevesinde tek kontrol ister.

### Arama durumu kabukta durur

`useShellSearch` modül düzeyinde tek bir `open` ref tutar. Diyalog ve `keydown` dinleyicisi `AppLayout` içindedir; ikon `AppDirectory` araç çubuğundadır ve aynı composable'ı açar. Böylece `NDrawer` içeriği çözülünce de `Cmd/Ctrl+K` çalışır. Dinleyici capture fazındadır ve kısayolu işlediğinde `preventDefault` çağırır; tarayıcının adres çubuğu bağını kabuk odaklandığında bırakır. Hedef `input`, `textarea` veya `contenteditable` ise ve diyalog kapalıysa olay işlenmez. Diyalog `NModal`dir, başlıksızdır, tek `NInput` içerir, açılınca odağı alana verir. Kapatma: Escape, maske, ikonun yeniden tıklanması, kısayol. Metin yerel `ref` olarak kalır. `DirectorySearch` kutusu bu ikon ve diyalog olur.

Alternatif: diyaloğu araç çubuğunun içine koymak. Atlandı. Çekmece kapalıyken bileşen ayakta olmayabilir.

### Hesap menüsü tek `NDropdown` olur

`DirectoryFooter` `UserMenu` ve onun sağında `NotificationBell` basar. Sayfalar ve yönetim dropdown'ları kalkar. Tetikleyici `block` bir `NButton`dur, daire değildir: avatar, `NEllipsis` ile görünen ad. `avatarUpdatedAt` doluysa `NAvatar` `:src` değeri `authApi.avatarUrl("thumb", avatarUpdatedAt)` olur. Boşsa `PersonAvatar` baş harf basar. Hata durumunda da baş harf görünür. Menü `placement="top-start"`. Seçenekler `type: "group"` ile Hesap, Çalışma, Yönetim, Tercihler sırasındadır. Yönetim grubu `user.role === "ADMIN"` iken children'a girer. Çıkış, gruplardan sonra `type: "divider"` ile ayrı bir satırdır. E-posta ve rol bugünkü `type: "render"` satırları olarak üstte kalır.

Gezinme anahtarları `profile`, `projects`, `time`, `users` rotalarına `router.push` eder ve `navigate` yayınlar. Seçili rota ilgili satıra bir onay ikonu basar. Rota kümesi bugünkü footer ile aynıdır: projeler `projects`, `project-create`, `project-detail`, `project-members`; zaman `time`; kullanıcılar `users`, `user-detail`; profil `profile`.

Tercihler, grup çocuğu değil, menünün kökünde `type: "render"` bir bloktur. Naive grup çocuklarında `render` düğümünü çizmez. Blok `ThemeToggle` ile `LocaleSwitcher` basar. İç tıklama `@click.stop` ile dropdown seçimine çıkmaz; `@select` bu anahtarları yok sayar. Menü açık kalır, rota değişmez. `AuthLayout` ve `JoinLayout` bu iki bileşeni kendileri basmaya devam eder.

Alternatif: tema ve dili araç çubuğuna ikon olarak koymak. Atlandı. Üst bar kalkınca tercihlerin yeri hesap menüsü olarak spec'te duruyor.

### Zil hesap tetikleyicisinin sağına iner

`NotificationBell` `DirectoryFooter` içinde, `UserMenu` tetikleyicisinin sağında durur. Sorgu, sekme, rozet ve göz düğmesi aynı kalır. `NPopover` `placement` değeri `top-end` olur; liste yukarı, sütunun içine doğru açılır. `AppTopbar` bu bileşeni basmaz.

## Risks / Trade-offs

- [Dar ekranda rozet çekmece açılmadan görünmez] → Zil dizin alt şeridindedir. Çekmece kapalıyken okunmamış sayısı içerik çerçevesine taşınmaz.
- [`Cmd/Ctrl+K` tarayıcı adres çubuğuna gidebilir] → Capture dinleyicide `preventDefault`. Yazılabilir alanda ve diyalog kapalıyken olay tarayıcıya bırakılır.
- [Dropdown, render edilen tema satırında kapanabilir] → İç kontrollerde `@click.stop`; `@select` yalnız gezinme ve çıkışı işler.
- [Küçük tetikleyicide `sm` avatar fazla büyük iner] → Tetikleyici `thumb` ister. Profil sayfası `sm` kullanmaya devam eder.

## Migration Plan

Panel derlemesi yeterlidir. Sunucu, çerez ve veritabanı aynı kalır. Geri almak panel sürümünü bir önceki kabuğa döndürmektir. Kullanıcı verisi taşınmaz.
