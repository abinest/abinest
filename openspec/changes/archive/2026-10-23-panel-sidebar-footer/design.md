# Design

## Context

Dizin sütunu `AppDirectory` içindedir. Ağaç `DirectoryTree`, altındaki metin menü `AppNav` içindeki `NMenu` satırlarıdır. Hesap menüsü `UserMenu` olarak `AppTopbar` sağındadır ve ad metnini düğme olarak basar. Panel rotası `DashboardView` içinde karşılama ve hesap kartıdır. Dizin verisi `useDirectoryQuery` ve `queryKeys.directory` ile okunur. Proje oluşturma `projectsApi.create`, workspace ve oda oluşturma `workspacesApi.create` ile `workspacesApi.createRoom` üzerinden gider. Oda oluşturma `id` döner. Baş harf kuralı `PersonAvatar` içindedir. Motivasyon `proposal.md` içindedir. Davranış `specs/panel-directory-shell/spec.md` içindedir.

## Goals / Non-Goals

**Goals:**

- Alt şeridi mevcut dizin sütununun flex düzeninde, ağacın dışında tutmak.
- Panel inişini `DashboardView` içinde, paylaşılan dizin sorgusundan türetmek.
- Kurulum adımını dizin verisinden türetmek. Ayrı bir kurulum kaydı tutmamak.

**Non-Goals:**

- `ProjectCreateView` akışını değiştirmek. O ekran proje detayına gitmeye devam eder.
- Router'daki giriş, bilinmeyen adres ve yetkisiz rol dönüşlerini başka bir rotaya almak.
- Son açılan odayı hatırlamak.
- Ayarlar ekranı.

## Decisions

### Alt şerit `AppNav` yerine geçer

`AppDirectory` ağaçtan sonra `DirectoryFooter` basar. `AppNav` kalkar. Üst araç çubuğu ve kayan ağaç yerinde kalır. Sütun `height: 100%` flex kolonudur. Ağaç `flex: 1` ve `min-height: 0` ile kayar. Footer kolonun son çocuğudur, bu yüzden kaydırınca yerinde kalır. Dar ekranda aynı sütun `NDrawer` içine girdiği için footer çekmecede de durur.

`DirectoryFooter` üç `NDropdown` tutar. Sayfalar ve yönetim `placement="top-start"`, hesap `placement="top-end"`. Tek bir `openKey` aynı anda bir menüyü açık bırakır. Sayfalar ikonu `LayoutGridIcon`, yönetim ikonu `UsersIcon`. Seçili rota `NButton` `type="primary"` olur. Hesap, mevcut `UserMenu` çıkış akışını kullanır. Tetik, ad metni yerine `PersonAvatar` olur. `size` 28. Menüdeki e-posta satırı kalır. Rol satırı `users.roleAdmin` ve `users.roleUser` ile basılır. `AppTopbar` `UserMenu` basmaz.

Alternatif: metin satırlarını ikon yapmak ve hesabı üst barda bırakmak. Atlandı. İki grup ve hesap aynı şeritte toplanıyor.

### Panel inişi view içindedir

`DashboardView` `useDirectoryQuery` okur. Sorgu beklerken `common.loading`, hata verince `useErrorMessage` basılır. İlk aktif workspace odası bulunursa `router.replace({ name: "rooms", params: { roomId } })` çalışır. `replace` panel rotasını geçmişte bırakmaz. Başka rotalar bu view'i açmadığı için yönlendirme onlarda çalışmaz. `router.beforeEach` içindeki panel dönüşleri değişmez.

İlk oda yürüyüşü saf bir fonksiyondadır. Projeler dizin dizisinin sırasındadır. Workspace'ler `position` sırasındadır. `archivedAt === null` olan ilk `ANNOUNCEMENT` veya `CHAT` oda hedeftir.

```mermaid
flowchart TD
  dash[DashboardView]
  query["useDirectoryQuery"]
  dash --> query
  query -->|pending| loading["common.loading"]
  query -->|error| err["locale error"]
  query -->|success| walk["firstActiveRoom"]
  walk -->|room id| replace["router.replace rooms"]
  walk -->|none| step["setupStep"]
  step -->|no project| projectForm["projectsApi.create"]
  step -->|admin project, no workspace| workspaceForm["workspacesApi.create"]
  step -->|admin project, first workspace| roomForm["workspacesApi.createRoom"]
  step -->|no admin project| memberCopy["member explanation"]
  projectForm -->|invalidate directory| query
  workspaceForm -->|invalidate directory| query
  roomForm -->|room id| replace
```

### Kurulum adımı dizinden türer

`setupStep` aynı dizin nesnesini okur.

- Proje yoksa adım `project`.
- `membershipRole === "ADMIN"` olan ilk proje yoksa adım `member`.
- O projenin workspace'i yoksa adım `workspace`.
- Varsa adım `room` ve hedef o projenin ilk workspace'idir.

Proje formu `createProjectSchema` ile doğrulanır. Başarıda `queryKeys.projects.all` ve `queryKeys.directory` geçersiz kılınır. View proje detayına gitmez. Workspace ve oda formları `DirectoryCreate` ile aynı şemayı ve `CHAT` başlangıcını kullanır. Oda başarısında dönen `WorkspaceRoom.id` ile `replace` çalışır ve dizin geçersiz kılınır. Boş ad istek atmaz. Hata `messageFor` ile adımda kalır. Gönder düğmesi mutation bitene kadar meşguldür.

Üye kopyası form basmaz. Dizin satırından workspace veya oda eklemek bugünkü `DirectoryCreate` ile durur. Rehber açıkken dizin değişirse adım yeniden türer.

Yönerge `NCard` ve `NForm` kullanır. Yeni renk paleti ve yardımcı sınıf sayfası yoktur. Metinler `en.ts` ve `tr.ts` içine `dashboard.setup` altında eklenir. İkon adları `nav.pages` ve `nav.admin` olur.

### Kabuk ilişkisi

```mermaid
flowchart LR
  subgraph column [AppDirectory]
    name[app name]
    archive[archive control]
    tree[DirectoryTree]
    footer[DirectoryFooter]
  end
  subgraph bar [AppTopbar]
    search[DirectorySearch]
    locale[LocaleSwitcher]
    theme[ThemeToggle]
    bell[NotificationBell]
  end
  footer --> pages[pages NDropdown]
  footer --> admin[admin NDropdown]
  footer --> account[UserMenu avatar]
  pages --> projectsRoute["/projects"]
  pages --> timeRoute["/time"]
  admin --> usersRoute["/users"]
```

Yönetim düğmesi yalnız `user.role === "ADMIN"` iken basılır. Çekmece, footer'dan rota açılınca `AppDirectory` `navigate` olayını bugünkü gibi yukarı taşır ve `AppLayout` çekmeceyi kapatır.

## Risks / Trade-offs

- [Soğuk dizin sorgusu panelde bir an yükleme metni gösterir] → Sidebar aynı sorguyu kabuk açılınca başlatır. Önbellek doluysa yönlendirme aynı turda olur. Karşılama kartı basılmaz.
- [İlk oda ada göre ilk projedir, son kullanılan oda değildir] → Spec bunu seçer. Ayrı bir son oda kaydı yok.
- [Üye, odası olmayan bir projedeyken form görmez] → Kopya bunu söyler. Proje oluşturma yalnızca dizinde hiç proje yokken açıktır.
- [`ProjectCreateView` hâlâ detaya gider] → Rehber ayrı giriş noktasıdır. İki akış birbirinin başarısını paylaşmaz.

## Migration Plan

Panel sürümü yeter. Veri taşınmaz. Geri almak panel kabuğunu ve panel sayfasını eski haline döndürmektir. Eski metin satırları ve karşılama kartı API'ye bağlı değildir.

## Open Questions

Yok.
