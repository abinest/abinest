# Design

## Context

`DirectoryTree.vue` workspace oda satırını `room.name` ve `NBadge` ile basar. `workspace.rooms` öğesi `workspaceRoomSchema` üzerinden gelir; `kind` alanı `ANNOUNCEMENT` veya `CHAT` değerini taşır. Aynı dosya özel ve grup odalarını ayrı döngülerde, bölüm başlığıyla basar. Panelde bu türlerin etiketleri `rooms.thread` ve `rooms.chat` olarak durur. İkonlar `@lucide/vue` içinden `*Icon` adıyla alınır. Bkz. proposal.md ve `specs/panel-directory-shell/spec.md`.

## Goals / Non-Goals

**Goals:**

- Workspace oda satırı `kind` değerinden iki ayrı ikon seçsin.
- İkonun erişilebilir adı mevcut locale etiketinden gelsin.

**Non-Goals:**

- Oda satırlarını tür başlıklarına bölmek.
- Özel ve grup satırlarına tür ikonu eklemek.
- Yeni locale anahtarı, istek, sözleşme veya kalıcı veri.

## Decisions

### Satırdaki tür ikonu

Yalnız workspace odası döngüsü değişir. `CHAT` satırı `HashIcon`, `ANNOUNCEMENT` satırı `MessagesSquareIcon` kullanır. İkisi de 16 px olur ve `currentColor` ile düğmenin rengini alır. İkon `aria-hidden` kalır. Hemen yanında görsel olarak gizlenmiş bir `span` etkin dildeki `rooms.chat` veya `rooms.thread` metnini taşır, böylece düğmenin erişilebilir adı tür etiketini ve oda adını birlikte okur. Görünen ad ve okunmamış rozeti aynı `NFlex` satırında kalır. Seçim hâlâ `openRoom` ile `/rooms/:roomId` açar.

```mermaid
flowchart TD
  query["useDirectoryQuery"] --> tree["DirectoryTree"]
  tree --> rooms["workspace.rooms"]
  rooms --> kind{"room.kind"}
  kind -->|ANNOUNCEMENT| thread["MessagesSquareIcon aria-hidden + gizli rooms.thread"]
  kind -->|CHAT| chat["HashIcon aria-hidden + gizli rooms.chat"]
  thread --> row["görünen room.name ve NBadge"]
  chat --> row
  row --> open["openRoom /rooms/:roomId"]
  tree --> other["privateRooms ve groupRooms"]
  other --> plain["mevcut etiket, tür ikonu yok"]
```

Alternatif: `ANNOUNCEMENT` için megafon ikonu. Panel bu odaya konu der; megafon oluşturma formundaki etiketle çelişir. Alternatif: ikonun üstüne tooltip. Erişilebilir ad zaten düğme metnindedir; ikinci bir katman satırı kalabalıklaştırır.

### Gizli etiket

Gizleme `DirectoryTree.vue` içinde yerel bir sınıftadır: öğe akıştan kırpılır, ekran okuyucu metni kalır. Yeni bir bileşen yoktur.

Alternatif: ikonun `aria-label` değeri. Düğme hem ikon etiketini hem görünen adı birleştirirken çift okuma riski vardır. Metin düğümünün tek kaynak olması bunu keser.

## Risks / Trade-offs

- [Dar sütunda ad kısalır] İkon 16 px yer kaplar. Tür başlığı eklenmez; rozet sağda kalır.
- [İki şekil ilk bakışta tanıdık olmayabilir] Erişilebilir ad, oluşturma formundaki Sohbet ve Konu sözcüklerini kullanır. Ayrı bir sözlük eklenmez.

## Migration Plan

Veri taşınmaz. Panel derlemesi satırı günceller. Geri alma önceki panel derlemesine dönmektir.
