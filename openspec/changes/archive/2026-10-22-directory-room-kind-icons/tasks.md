# Tasks

## 1. Dizin satırı

- [x] 1.1 `apps/panel/src/components/layout/DirectoryTree.vue` içinde yalnız workspace oda döngüsünü güncelle. `CHAT` satırı 16 px `HashIcon`, `ANNOUNCEMENT` satırı 16 px `MessagesSquareIcon` göstersin; ikon `aria-hidden` olsun. İkonun yanında, akıştan kırpılan yerel bir sınıfla gizlenmiş `span` etkin dildeki `rooms.chat` veya `rooms.thread` metnini taşısın. Görünen `room.name` ve `NBadge` aynı satırda kalsın. `openRoom` aynı kalsın. Özel ve grup döngülerine tür ikonu eklenmesin. Yeni locale anahtarı eklenmesin. Dosyada iki ikon dalının ve özel/grup şablonlarında tür ikonunun olmadığını doğrula.

## 2. Doğrulama

- [x] 2.1 `pnpm --filter @abinest/panel typecheck` geçsin. Tarayıcıda bir workspace altında bir konu ve bir sohbet satırının farklı ikonlar, görünen oda adları ve okunmamış rozeti gösterdiğini, satır seçiminin `/rooms/:roomId` açtığını, direkt ve grup satırlarında bu ikonların olmadığını doğrula.
