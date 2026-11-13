# Proposal

## Why

Ekip sohbeti ve konu odalarında ekran görüntüsü, PDF ve ofis dosyası paylaşmak günlük işin parçası; bugün composer yapıştırma/sürüklemeyi yutuyor ve `File` primitive'i yalnız yükleyene açık. Dosya API'si bu tüketici için kasıtlı olarak oda ACL'siz bırakıldı; mesaj sarmalayıcısı olmadan oda üyesi eki göremez.

## What Changes

- Prisma'ya `MessageAttachment` join modeli eklenir: `messageId`, `fileId`, `position`. `fileId` unique (bir dosya en fazla bir mesaja bağlanır). `File` üzerinde `roomId`, `visibility`, `purpose` veya status kolonu yoktur. Delta spec her kolon, ilişki, indeks, cascade, unique ve create-only migration kuralını sayar. Backfill yoktur; mevcut mesajların eki boş kalır.
- Kullanıcı dosyayı composer'da seçer; `POST /files` gönderim anında çalışır, sonra `POST /rooms/:roomId/messages` gövdesinde `fileIds` ile claim eder. Claim aynı transaction'da mesaj + join satırlarını yazar. Yalnızca yükleyenin, henüz bağlanmamış dosyası kabul edilir. Seçilip gönderilmeden kaldırılan dosya yüklenmez.
- **BREAKING** Mesaj create/list/get/patch ve realtime `message.created` / `message.updated` gövdeleri zorunlu `attachments[]` taşır (eki yoksa boş dizi). `storageKey` ve `uploadedById` dönülmez.
- Sohbet, özel oda, grup ve thread yanıtı, gövde boşken en az bir dosya ile gönderilebilir. Thread kökünde başlık zorunlu kalır; gövde ve ek ikisi de boş olabilir (bugünkü kök).
- Oda üyesi baytı `GET /messages/:messageId/files/:fileId/content` wrapper'ından okur. `GET /files/:id` ve content'i yükleyene özel kalır.
- Bağlı dosya `DELETE /files/:id` ile silinemez (`409 FILE_IN_USE`). Mesaj satırı oda veya workspace silinince düştüğünde bağlı `File` satırları ve storage blob'ları da silinir. Mesajı tek başına silen bir uç eklenmez.
- Panel composer'a ataç, yapıştır/sürükle ve chip şeridi eklenir. Markdown image ekleme kapalı kalır. `image/jpeg|png|gif|webp` akışta inline preview, diğer izinli mime'ler chip + indirme. Düzenleme `fileIds` değiştirmez.
- Mesaj başına dosya adedi veya toplam boyut tavanı yoktur. Dosya başı 10 MiB ve mevcut mime listesi durur.
- `design.md` zorunludur ve yükleme → claim → okuma ile oda silmede blob purge akışını Mermaid ile gösterir.

**Non-goals:** Spotlight/OCR ek araması; `image-process` varyantı; presigned URL; mesaj silme ucu; düzenlemede ek ekleyip çıkarma; markdown image; File primitive'ine `roomId`/`visibility`; oda başına tavan; lightbox.

## Capabilities

### New Capabilities

- `message-attachments`: Mesaj–dosya join'i, create anında claim, boş gövde + dosya, wrapper content, payload `attachments[]`, bağlı dosyayı silme yasağı, mesaj (oda/workspace ile) silinince blob purge, panel ataç/chip/inline preview.

### Modified Capabilities

- `files`: Bağlı dosyada `DELETE /files/:id` `409 FILE_IN_USE` döner; uploader-only metadata/content ve File şema yasağı (`roomId`/`visibility` yok) durur.
- `room-messages`: Create `fileIds` kabul eder; sohbet/yanıt gövdesi dosya varken opsiyonel olur; list/get/create/patch `attachments` döner; patch ek değiştirmez.
- `message-composer`: Ataç, yapıştır/sürükle, chip şeridi ve file-only gönderim; markdown image yasağı durur; görseller inline, diğerleri chip.
- `message-outbox`: Kuyruk `fileIds` tutar (blob tutmaz); file-only girebilir; retry aynı id'leri gönderir; outgoing satır preview/chip basar.
- `realtime-room-events`: `message.created` ve `message.updated` içindeki mesaj `attachments` içerir.
- `workspace-rooms`: Workspace veya oda silinince o mesajlara bağlı File satırları ve blob'lar da silinir.
- `panel-directory-shell`: Sohbet akışı, thread kartı ve thread detayı ekleri gövdenin altında gösterir.

## Impact

- `@abinest/contracts`: `fileIds` create envelope'da; `attachments` `messageSchema`'da; `FILE_IN_USE`; sohbet/yanıt şemasında boş gövde + dosya.
- `apps/api`: `MessageAttachment` + create-only migration; `MessageFilesService`; create claim; content GET; `FilesService.delete` bağlı kontrolü; workspace/oda silmede purge; birim testleri; Bruno.
- `apps/panel`: `files` API client; composer ataç/paste/drop; outbox `fileIds`; mesaj satırında inline preview ve chip; i18n; DESIGN.md Rich Message Field notu.
- `STORAGE_ENABLED` kapalıyken `POST /files` yok; dolu `fileIds` create `422`; content 404; ataç gizli.
- Veritabanı işi spec'lerde sayılır; şema gerçeği `design.md`'de tekrar edilmez.
