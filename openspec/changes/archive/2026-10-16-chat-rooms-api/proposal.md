# Proposal

## Why

Panel bir sohbet kabuğuna dönecek; sol dizin proje, workspace ve oda ağacını, ayrıca proje dışı 1-1 ve grup sohbetlerini gösterecek. Bugün `Project` ve `Membership` duruyor, workspace, oda ve mesaj yok. UI'dan önce HTTP API ve şema kilitlenmezse dizin şekli panelde yeniden kırılır.

## What Changes

- Prisma'ya `Workspace`, `Room`, `RoomParticipant` ve `Message` eklenir. `Room.kind` kümesi `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, `GROUP`. `directKey` yoktur.
- Üye olunan projelerin workspace ve odalarını, çağıranın özel ve grup odalarını tek dizin cevabında döndüren bir uç eklenir.
- Proje üyelik admini o projede workspace ve (duyuru / chat) oda oluşturur, adlandırır, siler. Üye bu ağacı okur ve mesaj yazar. Workspace ve oda üye tablosu tutmaz.
- Giriş yapmış kullanıcı başka bir kullanıcıyla 1-1 oda açar veya var olanı alır (`Room` + iki `RoomParticipant`). Grup oda en az üç katılımcıyla açılır.
- Tek `Message` tablosu duyuru kökü, duyuru cevabı ve düz sohbet satırını taşır. Mesaj düzenleme, silme, ek, arama ve WebSocket bu değişikliğin dışındadır.
- Panel, kabuk, i18n ve mevcut proje / süre / üye ekranları değişmez.

## Capabilities

### New Capabilities

- `workspace-rooms`: Proje altındaki workspace ve oda ağacı, dizin ucu, görünürlük (proje üyeliği veya `RoomParticipant`), 1-1 find-or-create, grup katılımcıları, okundu / gizle.
- `room-messages`: Oda türüne göre mesaj yazma ve imleçli okuma (duyuru kökü + cevap, chat / 1-1 / grup düz akış).

### Modified Capabilities

- _(yok)_ `project-membership`, `project-join-link` ve `weekly-time-entry` aynı kalır. Proje oluşturmak workspace açmaz.

## Impact

- `@abinest/contracts`: workspace, oda, katılımcı, mesaj ve dizin şemaları; yeni `ErrorCode` değerleri.
- `apps/api`: Prisma modelleri ve create-only migration; `workspaces`, `rooms`, `messages` modülleri; birim testleri; `bruno/` altında dizin, workspace, oda ve mesaj istekleri.
- `apps/panel` bu değişiklikte dokunulmaz. İnsan araması (DM hedefi) bu dilimde yoktur; 1-1 açılışı `userId` ister.
