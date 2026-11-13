# Proposal

## Why

Workspace altındaki konu ve sohbet odaları dizinde aynı satır olarak duruyor. Tür `GET /directory` cevabında var; oda açılınca ekran da ayrılıyor. Kullanıcı satıra bakınca hangisini açacağını göremiyor.

## What Changes

- Her `ANNOUNCEMENT` workspace oda satırı, adın önünde bir konu ikonu gösterir. Her `CHAT` workspace oda satırı, adın önünde farklı bir sohbet ikonu gösterir.
- İkon, etkin dildeki mevcut konu ve sohbet etiketini erişilebilir ad olarak taşır. Oda adı, okunmamış rozeti ve `/rooms/:roomId` açılışı aynı kalır.
- `PRIVATE` ve `GROUP` satırları bölüm başlıklarıyla kalır; bu ikonları almaz. Odalar tür başlıklarına bölünmez.
- Kalıcı veri değişmez. API, Prisma ve `@abinest/contracts` aynı kalır.
- `design.md` dizin satırının türden ikona giden akış diyagramını içerir.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `panel-directory-shell`: Workspace dizin satırları `ANNOUNCEMENT` ve `CHAT` türlerini ayrı ikonlarla gösterir.

## Impact

- `apps/panel/src/components/layout/DirectoryTree.vue`. Etiketler mevcut `rooms.thread` ve `rooms.chat` metinleridir; yeni kopya gerekmez.
- `GET /directory` içindeki `workspaceRoomSchema.kind` kullanılır. Yeni istek, şema veya migrasyon yoktur.
