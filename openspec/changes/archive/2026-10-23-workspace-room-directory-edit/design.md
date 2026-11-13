# Design

## Context

Dizin `GET /directory` ile gelir. Workspace ve oda satırları elle yazılmış düğmelerdir. Ağaç bileşeni ve sürükleme kütüphanesi yoktur. Ad güncelleme `PATCH` uçları vardır ve slug'ı yeniden üretir. Oda oluşturma ve silme `directory.changed` yayınlar. Ad güncelleme yayınlamaz. Oda ekranı `GET /rooms/:roomId` ile odayı okur ve türe göre `MessageStream` veya `ThreadList` basar. Mesaj oluşturma `loadVisibleRoom` sonrası türe ayrılır.

Gereksinimler `specs/workspace-rooms/spec.md`, `specs/room-messages/spec.md` ve `specs/panel-directory-shell/spec.md` içindedir. Motivasyon `proposal.md` içindedir.

## Goals / Non-Goals

**Goals:**

- Sıra ve arşivi mevcut workspace servisinde, üyelik `ADMIN` kontrolüyle yazmak.
- Panelde arşiv görünümünü ayrı bir istek olmadan, düzenleme modunu proje satırında tutmak.
- Arşiv odanın mesaj ekranını bugünkü okuma yoluyla açık bırakıp yazma yüzeyini kapatmak.

**Non-Goals:**

- Workspace arşivi, odanın workspace'ler arası taşınması, sert silmenin kaldırılması, özel ve grup odalarının sırası.
- Naive UI ağacına geçmek.

## Decisions

### Sıra alanı ve arşiv zamanı

`Workspace.position` zorunlu tam sayıdır. `Room.position` yalnız arşivlenmemiş `ANNOUNCEMENT` ve `CHAT` odalarında doludur. `Room.archivedAt` arşivi taşır. Ayrı bir durum enum'u yoktur. Position üzerinde veritabanı benzersizliği yoktur. Kardeş sıra, yazma transaction'ında `0..n-1` olarak yeniden yazılır. Bu, sıra değişiminde geçici çakışmayı ve ek bir unique index'i ortadan kaldırır.

Alternatif: tek bir `sortKey` metni. Atlandı. Tam sayı, append ve backfill için yeterli.

### Migration

`pnpm --filter @abinest/api db:create-migration -- --name workspace_room_order` kolonları üretir. Prisma, mevcut satırı olan `Workspace.position` için doğrudan `NOT NULL` üretebilir. Üretilen dosyada kolon önce nullable eklenir, spec'teki ada göre backfill çalışır, sonra `Workspace.position` `NOT NULL` yapılır. Bu backfill ve `NOT NULL` adımı dosyadaki tek elle yazılan SQL'dir. `Room.position` ve `Room.archivedAt` nullable kalır. Uygulama hard-reset istemez.

### Yazma uçları

Mevcut controller'a, `order` slug'ından önce çözülecek rotalar eklenir:

- `PUT /projects/:slug/workspaces/order`
- `PUT /projects/:slug/workspaces/:workspaceSlug/rooms/order`
- `POST /projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug/archive`
- `POST /projects/:slug/workspaces/:workspaceSlug/rooms/:roomSlug/restore`

Sıra yazması kardeş id kümesini karşılaştırır, transaction içinde position yazar, `204` döner. Arşiv, `archivedAt` yazar, position'ı boşaltır ve kalan aktif odaları sıkı sıraya çeker. Geri açma position'ı `max + 1` yapar. Ad güncellemesi, sıra, arşiv ve geri açma, oda oluşturma ve silmede olduğu gibi proje üyelerine `directory.changed` yayınlar.

`create` ve `createRoom` transaction'ı yeni satırı listenin sonuna koyar. Slug üretimi `order` değerini `new` ile aynı şekilde ayırır.

### Mesaj reddi

`MessagesService.create`, görünür oda `ANNOUNCEMENT` veya `CHAT` ise ve `archivedAt` doluysa transaction'dan önce `409` `ROOM_ARCHIVED` döner. `GET /rooms/:roomId` yanıtına `archivedAt` eklenir. Özel ve grup odasında alan null kalır. Liste ve okuma cursor'ı değişmez.

### Panel

Arşiv düğmesi `AppDirectory` içinde, uygulama adının altında ve kayan ağacın üstünde durur. Basılı durum `DirectoryTree`'ye prop olarak iner. Dizin yanıtı arşiv odaları zaten taşıdığı için düğme istek atmaz. Ağaç, düğme kapalıyken `archivedAt` dolu satırları filtreler.

Düzenleme modu, proje id'sini tutan yerel bir durumdur. Yalnız o satırda `membershipRole === 'ADMIN'` ise düğme görünür. İkinci proje, birincinin modunu kapatır. Mod açıkken o projenin workspace listesi ve her açık workspace'in aktif oda listesi ayrı `sortablejs` listesidir. Liste grupları paylaşılmaz. Böylece oda başka workspace'e düşmez. `sortablejs` doğrudan kullanılır. `@vueuse/integrations` eklenmez. Sürükleme, satırdaki dal, ekleme, ad, arşiv ve geri açma düğmelerinden başlamaz. Dokunmatik çekmecede kısa bir gecikme kaydırma ile sürüklemeyi ayırır.

Bırakınca panel sırayı hemen gösterir, `PUT` bitene kadar kontrol meşgul kalır ve hata olursa dizin sorgusunu yeniden okuyup eski sıraya döner. Başarıda kısa onay çıkar, mod açık kalır.

Ad diyaloğu `NModal` olur. Oluşturma formu popover olarak kalır. Diyalog mevcut `PATCH` ad uçlarını çağırır. Kapanmak modu kapatmaz.

`RoomView`, `archivedAt` dolu bir sohbet veya thread odasında composer, thread açma ve yanıt kontrollerini basmaz. Akış ve thread listesi kalır.

```mermaid
flowchart TD
  toolbar[AppDirectory arsiv dugmesi]
  edit[Proje satiri duzenle dugmesi]
  tree[DirectoryTree]
  dialog[Ad diyalogu]
  api[WorkspacesService]
  messages[MessagesService.create]
  db[(position ve archivedAt)]
  event[directory.changed]
  other[Diger paneller dizini yeniden okur]
  room[RoomView]

  toolbar -->|yerel gorunurluk| tree
  edit -->|tek proje id| tree
  tree -->|ad| dialog
  dialog -->|PATCH ad| api
  tree -->|PUT sira veya POST arsiv| api
  api --> db
  api --> event
  event --> other
  event --> tree
  room -->|GET oda archivedAt| messages
  messages -->|arsivli yazma 409| db
```

## Risks / Trade-offs

- [Create-only SQL mevcut satırda `NOT NULL` ekler] → Migration planındaki nullable, backfill, `NOT NULL` sırası.
- [Sürükleme, dal ve oda açma tıklamasıyla çakışır] → Mod kapalıyken sürükleme yoktur. Mod açıkken düğmeler sürükleme filtresindedir ve workspace odası rota açmaz.
- [Dar çekmece kaydırırken sürüklenir] → Dokunmatik gecikme. Tutamak eklenmez.
- [İki yöneticinin sırası yarışır] → Son yazan kazanır. `directory.changed` diğer ekranı sunucu sırasına çeker. Position unique olmadığı için yazma kilitlenmez.
- [Slug `order` ayrılır] → `order` adlı ilk kayıt `order-2` olur. Mevcut `new` kuralıyla aynı sürpriz.

## Migration Plan

1. Prisma alanlarını ve index'leri ekle.
2. Create-only migration üret, backfill ve `Workspace.position` `NOT NULL` adımını aynı dosyaya koy.
3. Sözleşme, API ve panel bu sırayla gelir. Eski panel yeni alanları yok sayamaz. Alanlar eklendikten sonra panel aynı sürümde güncellenir.
4. Geri alma: panel eski sürüm arşiv satırını gizleyemez ve sırayı ada göre bekler. Bu yüzden API ve panel birlikte döner. Migration geri alınırken position ve `archivedAt` kolonları düşer. Arşiv bilgisi bu geri almada durmaz.

## Open Questions

Yok.
