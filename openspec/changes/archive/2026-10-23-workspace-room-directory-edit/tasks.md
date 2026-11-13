# Tasks

## 1. Sözleşme ve şema

- [x] 1.1 `@abinest/contracts` içine `ROOM_ARCHIVED` ve `ROOM_NOT_ARCHIVED` kodlarını HTTP `409` ile ekle. Dizin workspace öğesine `position`, workspace odasına `position` ve `archivedAt`, oda okuma şemasına `archivedAt` ekle. Sıra gövdelerini `{ workspaceIds }` ve `{ roomIds }` olarak tanımla. `pnpm --filter @abinest/contracts typecheck` geçtiğini doğrula.
- [x] 1.2 `workspace-rooms` spec'indeki `Workspace.position`, `Room.position`, `Room.archivedAt`, index ve unique yokluğu kurallarını Prisma'ya işle. `pnpm --filter @abinest/api db:create-migration -- --name workspace_room_order` ile migration üret. Üretilen SQL'e ada göre position backfill'ini ve ardından `Workspace.position` `NOT NULL` adımını ekle. `PRIVATE` ve `GROUP` position'ının null kaldığını ve `archivedAt` için index eklenmediğini doğrula.

## 2. API

- [x] 2.1 Workspace ve oda oluşturma, yeni satırı kardeş listenin sonuna koysun. `order` slug'ı `new` ile aynı suffix kuralıyla ayrışsın. Dizin workspace'leri position'a göre, aktif odaları arşivlilerden önce position'a göre, arşiv odaları `archivedAt` sırasıyla dönsün. Service spec ile append, `order-2` ve dizin sırasını doğrula.
- [x] 2.2 `PUT /projects/:slug/workspaces/order` ve `PUT /projects/:slug/workspaces/:workspaceSlug/rooms/order` uçlarını ekle. Geçerli permütasyon `204` ve sıkı `0..n-1` yazsın. Eksik, fazla, tekrar veya arşiv id `422` bıraksın. `MEMBER` `403` alsın. Service spec ile bu üç sonucu doğrula.
- [x] 2.3 Arşiv ve geri açma uçlarını ekle. Arşiv mesajları silmesin, position'ı boşaltsın ve kalan aktif sırayı sıkılaştırsın. Geri açma odayı sona eklesin. Zaten arşivli oda `409` `ROOM_ARCHIVED`, arşivli olmayan geri açma `409` `ROOM_NOT_ARCHIVED`, `MEMBER` `403` dönsün. Üye arşiv odayı ve mesajlarını okuyabilsin. Service spec ile doğrula.
- [x] 2.4 Workspace ve oda adı güncellemesi, sıra, arşiv ve geri açma başarılarında proje üyelerine `directory.changed` yayınlasın. Reddedilen yazma yayınlamasın. Service spec ile yayın ve sessiz reddi doğrula.
- [x] 2.5 `MessagesService.create`, arşivli `CHAT` ve `ANNOUNCEMENT` odasında sohbet, thread kökü ve yanıtı `409` `ROOM_ARCHIVED` ile reddetsin ve mesaj yazmasın. `GET /rooms/:roomId` `archivedAt` taşısın. Özel ve grup odasında alan null kalsın. Message service spec ile üç reddi ve oda okumasını doğrula.

## 3. Panel

- [x] 3.1 `sortablejs` bağımlılığını panel paketine ekle. `en.ts` ve `tr.ts` içine arşiv düğmesi, düzenle düğmesi, ad diyaloğu, arşiv, geri açma, sıra onayı ve `ROOM_ARCHIVED` / `ROOM_NOT_ARCHIVED` metinlerini ekle. İki dilde anahtarların durduğunu doğrula.
- [x] 3.2 `AppDirectory` uygulama adının altında, kayan ağacın üstünde herkese açık arşiv düğmesini göstersin. Kapalıyken arşiv odalar gizli kalsın, açıkken kendi workspace'lerinin aktif odalarından sonra soluk görünsün. Düğme istek atmasın ve rotayı değiştirmesin. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 3.3 Proje satırında yalnız `ADMIN` için düzenle düğmesi olsun. Mod, dalı açmadan o projenin workspace ve aktif oda listelerini ayrı `sortablejs` listeleriyle sıralasın. Listeler grup paylaşmasın. Bırakınca `PUT` sırayı yazsın, hata eski sıraya dönsün, başarı modu açık bıraksın. Başka projenin düzenle düğmesi öncekinin modunu kapatsın. `MEMBER` düğmeyi görmesin.
- [x] 3.4 Düzenleme modunda workspace ve aktif oda satırından `NModal` ad diyaloğu açılsın. Kayıt mevcut ad `PATCH` uçlarını kullansın, boş ad gitmesin, başarı diyaloğu kapatsın ve modu açık bıraksın. Aktif oda satırında arşiv, arşiv görünümü açıkken soluk satırda geri açma olsun. Başarılı geri açma odayı listenin sonuna koysun.
- [x] 3.5 `RoomView`, `archivedAt` dolu sohbet odasında composer'ı, thread odasında gönderi ve yanıt kontrollerini basmasın. Mesajlar ve thread listesi görünsün. `directory.changed` sonrası ağaç yeni ad, sıra ve arşiv durumunu göstersin. Arşiv düğmesinin basılı hali ve açık düzenleme modu yerinde kalsın.

## 4. Doğrulama

- [x] 4.1 `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test`, `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [ ] 4.2 Elle: yönetici bir projede sırayı sürükler, ad diyalogundan değiştirir ve odayı arşivler. Üye arşiv düğmesiyle odayı görür, açar, yazamaz. Yönetici geri açınca oda listenin sonuna döner. Üye olunan ikinci projede düzenle düğmesi yoktur.
