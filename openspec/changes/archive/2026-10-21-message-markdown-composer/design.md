# Design

## Context

`MessageComposer` sohbet, özel oda, grup ve thread yanıtında `NInput` textarea kullanır. `ThreadComposer` başlığı düz `NInput`, gövdeyi textarea tutar. İkisi de `body` string'ini mevcut Zod şemasıyla doğrular. `MessageStream` ve `ThreadCard` gövdeyi `NText` ile basar. Mesaj gönderildikten sonra düzenlenmez. Panelde test çalıştırıcısı yoktur. Bkz. proposal.md ve `specs/message-composer/spec.md`.

## Goals / Non-Goals

**Goals:**

- Tek alan bileşeni iki yoğunlukta çalışsın: `compact` ve `thread`.
- Kayıt ve ekran aynı markdown string'i kullansın. Editör akışta tekrar açılmasın.
- Biçim kümesi spec'teki listeyle sınırlı kalsın. Açık ve koyu tema Naive değişkenlerinden gelsin.

**Non-Goals:**

- TipTap ücretli eklentileri, ortak düzenleme, panel için yeni bir test çalıştırıcısı.
- Sunucuda markdown ayrıştırmak.

## Decisions

### TipTap, başsız

Alan `@tiptap/vue-3` `useEditor` ve `EditorContent` ile kurulur. Paketler: `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/markdown`, `@tiptap/extension-link`, `@tiptap/extension-placeholder`. StarterKit içinden heading, strike, blockquote ve horizontal rule kapatılır. Link ve placeholder ayrıca eklenir. Markdown eklentisi gövdeyi string yapar: gönderimde `getMarkdown()`, boş alana `contentType: 'markdown'`.

Milkdown Crepe alternatifti. Belgesi markdown'dır; Vue 3 bağı vardır. Crepe kendi teması ve blok yüzeyini getirir. Tek satırlık sohbet alanına ve Naive temasına uymaz. Mention ile görsel daha sonra atom node isteyecek; bu kalıp TipTap eklentisinde durur.

Ücretli TipTap paketleri kurulmaz.

### İki yoğunluk, tek bileşen

`RichMessageField` `v-model` olarak markdown string tutar. `density` `compact` veya `thread` olur.

`MessageComposer` bu alanı gönder düğmesiyle aynı satırda kullanır. Seçim üzerinde Naive `NPopover` biçim kontrollerini açar; kontrol satırı eklemez. Kısayollar da açıktır: `**kalın**`, `` `kod` ``, satır başında `- ` ve `1. `.

`ThreadComposer` başlığı `NInput` bırakır. Gövde `thread` yoğunluğudur. Gövdenin üstünde `NButton` satırı aynı komutları çalıştırır: kalın, italik, satır içi kod, kod bloğu, madde listesi, numaralı liste, link.

Link her iki yoğunlukta `NPopover` içindeki `NInput` ile alınır. `http`, `https` ve `mailto` dışı adres editöre yazılmaz. Editörde link tıklanınca sayfa açılmaz.

Enter:

- `compact` ve imleç kod bloğunun dışındayken Enter gönderir. Kod bloğunun içinde Enter satır ekler.
- Shift+Enter her zaman yeni paragraf açar ve göndermez.
- `thread` gövdede Enter göndermez. Kod bloğunun dışında yeni paragraf, liste maddesinde TipTap'in liste davranışı, kod bloğunda yeni satır.

Paragrafların dış boşluğu sıfırdır. Yeni paragraf ekranda satır kırılımı gibi durur. Placeholder mevcut `rooms.body` metnidir. `disabled` editörü `setEditable(false)` yapar.

Doğrulama gönderimde kalır. `getMarkdown().trim()` mevcut `createChatMessageSchema` veya thread gövde şemasına girer. 4000 sınırı bu string'indir. Ayrı bir sayaç gösterilmez.

Yapıştırılan görsel ve dosya yok sayılır. HTML yapıştırması kümede kalan işaretlere iner; küme dışı düğümler düz metin olur.

### Ayrı renderer

`renderMessageMarkdown` saf fonksiyondur. `markdown-it` `html: false` ile çalışır ve heading, blockquote, hr, lheading, image, table kuralları kapalıdır. Çıktı DOMPurify'dan geçer. İzinli etiketler `p`, `br`, `strong`, `em`, `code`, `pre`, `a`, `ul`, `ol`, `li`. İzinli öznitelikler `href`, `rel`, `target`. `http`, `https` ve `mailto` dışı `href` kalkar. `http` ve `https` yeni sekmede `rel="noopener noreferrer"` alır.

`MessageBody` bu string'i basar. `MessageStream` satırı, canlı eklenen satır ve `ThreadCard` kök ile yanıtı bunu kullanır. Boş gövde bileşen basmaz. `vue/no-v-html` bu tek bağda, sanitize edilmiş string'i adlandıran bir istisna ister.

```mermaid
flowchart TD
  subgraph write [Yazma]
    MC[MessageComposer compact]
    TC[ThreadComposer govde]
    Field[RichMessageField TipTap]
    MD[markdown string]
    Zod[mevcut body semasi]
    Post[POST messages]
    MC --> Field
    TC --> Field
    Field -->|getMarkdown| MD
    MD --> Zod
    Zod --> Post
  end
  subgraph read [Okuma]
    Http[liste ve create yaniti]
    Live[message.created]
    Render[renderMessageMarkdown]
    Body[MessageBody]
    Stream[MessageStream]
    Card[ThreadCard]
    Post --> Http
    Http --> Stream
    Http --> Card
    Live --> Stream
    Stream --> Body
    Card --> Body
    Body --> Render
  end
```

### Stil

Alan scoped CSS ile çizilir. `style` ve `:style` kullanılmaz. `.ProseMirror` rengi ve kod zemini Naive metin ve yüzey değişkenlerinden gelir. Biçim kontrollerinin metinleri `en` ve `tr` içine eklenir.

## Risks / Trade-offs

- [TipTap'in markdown çıktısı ile `markdown-it` aynı kümede ayrışır] → Küme küçük tutulur. Tarayıcıda kalın, kod bloğu, liste ve link aynı gövdeyle yazılır ve geri okunur.
- [API her string'i kabul eder] → Renderer HTML'i kapatır, küme dışı kuralları tanımaz, DOMPurify ve şema filtresi uygular.
- [Eski gövdede `*` veya `#` varsa artık biçim veya düz metin olur] → Geriye dönük dönüştürme yoktur. Düz cümleler cümle olarak kalır.
- [4000 sınırına işaretler de girer] → Kullanıcı daha az görünür metin yazar. Sayaç eklenmez.
- [Kod bloğunda Enter gönderirse blok yazılamaz] → Compact Enter yalnız kod bloğunun dışında gönderir.
- [`panel-directory-shell` textarea yazar] → Bu change o ekranın composer ve gövde basımının yerine geçer. Diğer change'in dosyası düzenlenmez.
- [Geri alınca yeni mesajlar ham markdown görünür] → Geri alma panel diff'ini geri almaktır. Kayıtlı string geçerliliğini korur.

## Migration Plan

Şema değişmez. Yalnız panel gider. Dağıtım panel sürümüdür. Geri alma bu değişikliğin panel diff'ini geri almaktır.
