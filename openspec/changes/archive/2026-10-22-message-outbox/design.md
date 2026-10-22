# Design

## Context

Sohbet, thread kökü ve thread yanıtı ayrı `useMutation` tutar. Composer taslağı gönderince siler; başarı geri çağrısı aynı alanı bir kez daha siler. Sohbet düğmesi `isPending` iken kilitlenir, alan kilitlenmez. Thread kökü başarıda `rooms.threadPosted` basar. Üç başarı yolu mesajı ilgili sonsuz sorgunun ilk sayfasının başına yazar; sayfa yoksa yazmaz. Canlı `message.created` aynı id'yi `upsertMessage` ile yok sayar. `queryClient` `apps/panel/src/plugins/query.ts` içinde tek örnektir ve Pinia'dan sonra kaydolur. Panelde birim test koşucusu yoktur. Bkz. proposal.md ve `specs/message-outbox/spec.md`.

## Goals / Non-Goals

**Goals:**

- Üç gönderim tek bellek kutusunda, oda başına tek yolda istek.
- Onaylanmamış kayıt sorgu önbelleğine girmez. Onay, mevcut önbellek yazımını boş sayfada da çalıştırır.
- Saat yanındaki belirteç yükleme, başarı ve hatayı taşır. Hata kodu çevrilmeden durur.

**Non-Goals:**

- Hatalı kaydı silen kontrol, hatalı metni düzenleme. Başarı işareti ve yoldaki kayıt yenilemede tutulmaz.
- İstekte istemci kimliği, API veya canlı olay şeması, Prisma, Bruno.
- Panel için yeni test koşucusu.

## Decisions

### Kutu Pinia'da durur, önbellekte durmaz

`apps/panel/src/stores/outbox.store.ts` setup store'udur. Kayıtlar `items` dizisindedir. Onaylanan sunucu id'leri `acknowledgedIds` dizisindedir. İkisi de bellektedir. `failed` kayıtlar `localStorage` anahtarı `abitrack.outbox.failed.<userId>` altında durur. Store, kullanıcı id'si belli olunca bu listeyi geri yükler. Çıkış anahtarı siler. `queued` ve `sending` yazılmaz; yenilemede düşer.

Onaylanmamış kayıt `queryKeys.rooms.messages` veya `queryKeys.messages.replies` içine yazılmaz. O önbellekteki `sequence` okundu imini sürer. Canlı olay ve sayfa yenileme sahte id'yi düşürür veya çiftler.

Alternatif: kaydı sonsuz sorgunun ilk sayfasına sahte id ile koymak. Okundu imi ve yenileme ile çatışır.

```ts
type OutboxKind = "chat" | "thread" | "reply";
type OutboxStatus = "queued" | "sending" | "failed";

interface OutboxItem {
  clientId: string;
  roomId: string;
  kind: OutboxKind;
  threadId: string | null;
  title: string | null;
  body: string;
  author: { id: string; email: string; name: string | null };
  enqueuedAt: string;
  status: OutboxStatus;
  errorCode: string | null;
}
```

`clientId` `crypto.randomUUID()` olur. Yazar, gönderim anındaki `useAuthStore().user` kaydından `{ id, email, name: name ?? null }` kopyalanır. Oturum kullanıcısı yoksa kuyruğa girilmez. `enqueuedAt` o anın ISO saatidir.

### Pompa oda başına bir `sending` tutar

`enqueue` kaydı dizinin sonuna `queued` ekler ve `pump(roomId)` çağırır. Pompa, o odada `sending` varsa döner. Yoksa dizideki ilk `queued` kaydı `sending` yapar ve türüne göre mevcut istemciyi çağırır:

- `chat`: `messagesApi.createChat(roomId, { body })`
- `thread`: gövde boşsa `createThread(roomId, { title })`, değilse `{ title, body }`
- `reply`: `messagesApi.createReply(roomId, { parentId: threadId, body })`

Hata, kaydı yerinde `failed` yapar ve `normalizeError(error).code` yazar. Sonraki `queued` kayıt pompayı sürdürür. `retry(clientId)` kodu temizler, durumu `queued` yapar, kaydı dizide oynatmaz ve pompayı çağırır. `queued` ve `sending` aynı yükleme işaretini kullanır.

Başarı ve eşleşen canlı olay kaydı siler, sunucu id'sini `acknowledgedIds` içine koyar. Store `queryClient`'ı `@/plugins/query` üzerinden alır; `useQueryClient()` store kurulumunda çağrılmaz çünkü Pinia, sorgu eklentisinden önce kurulur.

Önbellek yazımı paylaşılan bir yardımcıya iner. Sayfa yoksa veya boşsa tek sayfalık `InfiniteData` kurulur: `pages: [{ data: [message], nextCursor: null, hasMore: false }]`, `pageParams: [undefined]`. Sayfa varsa bugünkü başa ekleme kalır ve aynı id ikinci kez eklenmez. Sohbet ve thread kökü `queryKeys.rooms.messages(roomId)` kullanır. Thread listesi zaten `lastActivityAt` ile yeniden sıralar. Yanıt `queryKeys.messages.replies(threadId)` kullanır.

İstek başlarken kullanıcı id'si kapanışa alınır. Cevap geldiğinde id değişmişse veya oturum yoksa önbelleğe ve `acknowledgedIds` üzerine yazılmaz. `failed` işareti de konmaz.

Alternatif: tek global kuyruk. Oda değiştirince ikinci odanın gönderimi birincisini bekler. Spec bunu istemez.

### Canlı olay yoldaki tek kayıtla eşleşir

`matchesInFlight` store yanında saf durur. `useRealtimeRooms` önbelleği bugünkü gibi yazdıktan sonra bunu çağırır. Eşleşme için kayıt `sending` olmalı, oda aynı olmalı, `message.author.id` oturum kullanıcısı olmalı ve gövde aynı olmalı.

- `reply`: `event.threadId` ve `message.parentId` kayıttaki `threadId` ile aynı.
- `thread`: `event.threadId` ve `message.parentId` boş, `message.title` kayıttaki başlıkla aynı.
- `chat`: `event.threadId` ve `message.parentId` boş, `message.title` boş dize. Sohbet satırı API'de `title: ""` olarak yazılır.

Eşleşince kayıt silinir ve sunucu id'si `acknowledgedIds` içine girer. HTTP cevabı aynı id'yi tekrar yazınca yardımcı ikinci kopyayı eklemez. Başka yazarın olayı kaydı yerinde bırakır.

Okundu imi `MessageStream.highestSequence` ve `ThreadList` içindeki dizi hesabında kalır. Bu hesap yalnız önbellekteki `sequence` değerlerini görür.

### Ekran kayıtları önbelleğin dışında birleştirir

`MessageStream` sunucu satırlarının ardından o odanın `chat` kayıtlarını dizi sırasında basar. Avatar grubu bu birleşik listede hesaplanır. `ThreadList` o odanın `thread` kayıtlarını dizinin ters sırasında, onaylı threadlerin üstünde basar. `ThreadCard` o `threadId` için `reply` kayıtlarını görünen yanıtların altında basar. Üçü de saatin yanında `MessageDeliveryMark` kullanır. Onaylı satır, id `acknowledgedIds` içindeyse başarı işareti alır. Kayıt `failed` ise çevrilmiş `errors.<code>` ve yeniden gönder kontrolü görünür. Vazgeç kontrolü yoktur.

`MessageComposer` ve `ThreadComposer` `busy` ve yazma `error` prop'larını bırakır. Sohbet composer'ı oda mesajları yüklenmeden `disabled` kalır. Gönder, doğrulamadan sonra alanı temizler ve metni yukarı verir. `ThreadList` formu bu olayda kapatır, başarıda değil. Üç başarı yolu `useMessage().success` çağırmaz.

İşaretin erişilebilir adları `en.ts` ve `tr.ts` içine girer. `.cursor/rules/panel.mdc` bu üç yazmayı meşgul kontrol, formdaki yazma hatası ve başarı onayı dışında bırakır; bildirim okundu istisnasının yanına yazılır.

Oturum id'si bir id'den `null`'a veya başka bir id'ye geçince store `items` ve `acknowledgedIds` temizlenir. İlk `null` → id geçişi kutuyu silmez.

```mermaid
flowchart TD
  composer["MessageComposer veya ThreadComposer"]
  view["MessageStream, ThreadList veya ThreadCard"]
  store["outbox store: items"]
  api["messagesApi createChat, createThread veya createReply"]
  cache["queryClient: rooms.messages veya messages.replies"]
  live["useRealtimeRooms message.created"]
  auth["auth store user id"]
  ack["acknowledgedIds"]

  composer -->|"gecerli taslak, alan temiz"| view
  view -->|enqueue| store
  store -->|"odada en fazla bir sending"| api
  api -->|Message| store
  store -->|"id ile upsert, bos sayfayi kur"| cache
  live -->|"id ile upsert"| cache
  live -->|matchesInFlight| store
  store -->|"kaydi sil, sunucu id ekle"| ack
  auth -->|"id null veya baska kullanici"| store
  store -->|"bu oda veya thread kayitlari"| view
  ack -->|"saat yaninda basari"| view
```

```mermaid
stateDiagram-v2
  [*] --> queued: enqueue
  queued --> sending: pompa odadaki ilk queued kaydi alir
  sending --> [*]: HTTP basarisi veya eslesen message.created
  sending --> failed: HTTP hatasi ve kayit duruyor
  failed --> queued: retry ayni yerde
```

## Risks / Trade-offs

- [Başka bir cihaz aynı gövdeyi, bu istemcinin yoldaki kaydıyla aynı anda yazarsa eşleşme kaydı erken siler] → HTTP cevabı aynı kullanıcıdaysa dönen mesajı yine yazar. Kısa bir boşluk kabul edilir. İstemci kimliği bu değişikliğin dışında.
- [Çıkış ile HTTP cevabı yarışır] → Cevap, istek başındaki kullanıcı id'si durmuyorsa önbelleğe yazılmaz.
- [Hatalı gövde oda değişince bellekte kalır] → Spec böyle ister. Yenileme ve çıkış düşürür.
- [Sohbet `title: ""` ile thread başlığı karışır] → Eşleşme türü ve başlığı birlikte ister. Boş thread başlığı API'ye gitmez.

## Migration Plan

Panel sürümü yeter. Veritabanı, sözleşme ve Bruno adımı yoktur. Geri alma panel sürümünü geri almaktır. Yoldaki kayıt yenilemede düşer. Hatalı kayıt aynı kullanıcının tarayıcısında kalır.

## Open Questions

Yok.
