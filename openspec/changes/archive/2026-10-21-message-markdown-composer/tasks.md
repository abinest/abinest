# Tasks

## 1. Bağımlılıklar

- [x] 1.1 `@abinest/panel` içine paket yöneticisiyle `@tiptap/vue-3`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/markdown`, `@tiptap/extension-link`, `@tiptap/extension-placeholder`, `markdown-it` ve `dompurify` ekle. Sürümleri elle yazma. `@types/markdown-it` gerekiyorsa onu da ekle. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.

## 2. Renderer

- [x] 2.1 `apps/panel/src/components/rooms/renderMessageMarkdown.ts` ekle. `markdown-it` `html: false` kullansın. `heading`, `blockquote`, `hr`, `lheading`, `image` ve `table` kuralları kapalı olsun. Çıktı DOMPurify'dan geçsin. İzinli etiketler `p`, `br`, `strong`, `em`, `code`, `pre`, `a`, `ul`, `ol`, `li` olsun. İzinli öznitelikler `href`, `rel`, `target` olsun. `http`, `https` ve `mailto` dışı `href` kalksın. `http` ve `https` linkleri `target="_blank"` ve `rel="noopener noreferrer"` alsın. Boş veya yalnız boşluk gövde boş string dönsün. Dosyada bu kuralların durduğunu ve `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 2.2 `MessageBody.vue` ekle. Boş gövde hiçbir şey basmasın. Dolu gövde `renderMessageMarkdown` çıktısını bassın. `vue/no-v-html` bu tek bağda, string'in sanitize edildiğini söyleyen bir istisna ile geçsin. `style` veya `:style` ekleme. `MessageStream.vue` satırındaki gövde `NText` yerine `MessageBody` kullansın; canlı eklenen satır aynı bileşenden geçsin. `ThreadCard.vue` kök ve yanıt gövdesi de `MessageBody` kullansın. Üç dosyada `NText` ile düz gövde basılmadığını ve `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.

## 3. Alan

- [x] 3.1 `en.ts` ve `tr.ts` içine `rooms` altında biçim kontrollerinin metinlerini ekle: kalın, italik, satır içi kod, kod bloğu, madde listesi, numaralı liste, link, link adresi ve linki kaldır. İngilizce ve Türkçe karşılıkları ayrı dursun. İki dosyada da bu anahtarların durduğunu doğrula.
- [x] 3.2 `RichMessageField.vue` ekle. `useEditor` ve `EditorContent` kullanılsın. StarterKit heading, strike, blockquote ve horizontal rule kapalı olsun. Link, placeholder ve Markdown eklentileri durulsun. `v-model` markdown string olsun; okuma `getMarkdown()`, yazma `contentType: 'markdown'` olsun. `density` `compact` veya `thread` olsun. `compact` seçimde satır açmayan bir `NPopover` ile aynı komutları sunulsun. `thread` gövdenin üstünde `NButton` satırı sunulsun. Link adresi `NPopover` içindeki `NInput` ile alınsın; `http`, `https` ve `mailto` dışı adres yazılmasın. Editörde link tıklaması sayfa açmasın. `compact` kod bloğu dışında Enter göndersin, kod bloğunda satır eklesin. Shift+Enter yeni paragraf açsın ve göndermesin. `thread` Enter göndermesin: kod bloğu dışında yeni paragraf, liste maddesinde liste davranışı, kod bloğunda yeni satır. Paragraf dış boşluğu sıfır olsun. Placeholder `rooms.body` olsun. `disabled` `setEditable(false)` yapsın. Yapıştırılan görsel ve dosya yok sayılsın. Inline `style` kullanılmasın. Renk Naive değişkenlerinden gelsin. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.

## 4. Composer bağları

- [x] 4.1 `MessageComposer.vue` textarea yerine `compact` `RichMessageField` kullansın. Alan ve gönder düğmesi tek satırda, dikey hizada kalsın. Gönderim `getMarkdown().trim()` değerini `createChatMessageSchema` ile doğrulasın. Boş ve 4000 üstü gövde gitmesin, alan doğrulamayı göstersin. Enter ile düğme aynı gönderimi çağırsın. `disabled` alanı kilitlesin. Gönderim bitene kadar düğme meşgul kalsın. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.
- [x] 4.2 `ThreadComposer.vue` başlığı düz `NInput` bıraksın. Gövde `thread` yoğunluğundaki `RichMessageField` olsun. Biçim satırı gövdenin üstünde kalsın. Enter gövdeyi göndermesin. Boş başlık gitmesin. Kırpılmış gövde boşsa istek gövdeyi taşımasın. 4000 üstü gövde gitmesin ve alan doğrulamayı göstersin. `pnpm --filter @abinest/panel typecheck` geçtiğini doğrula.

## 5. Doğrulama

- [x] 5.1 `pnpm --filter @abinest/panel typecheck` ve `pnpm --filter @abinest/panel lint` geçtiğini doğrula. API, Prisma ve `@abinest/contracts` diff'inde değişiklik olmadığını doğrula.
- [x] 5.2 Tarayıcıda şunları doğrula: sohbet composer'ı ve gönder düğmesi tek satırdadır; Enter `**merhaba**` gönderir ve akış merhaba'yı kalın basar; Shift+Enter satır kırar ve göndermez; kod bloğunda Enter satır ekler; boş gövde gitmez; thread başlığı düz kalır, gövde biçim satırının altındadır ve Enter orada göndermez; boş thread gövdesi isteğe girmez; `# Baslik`, görsel sözdizimi ve `<script>` yapı veya istek olarak basılmaz; `https` linki açılır, `javascript:` linki açılmaz; koyu temada alan okunur.
