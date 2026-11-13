# Proposal

## Why

Sohbet, özel oda, grup ve thread gövdesi düz textarea. Kalın, kod, liste ve link yazılamıyor; kayıtlı gövde ekranda da düz metin. Mention ve görsel daha sonra gelecek; onların oturacağı alan şimdi zengin metin olmalı, gövde ise bugünkü string sözleşmesinde kalmalı.

## What Changes

- `CHAT`, `PRIVATE`, `GROUP` composer'ı ve thread yanıt composer'ı tek satırda kalan bir zengin metin alanı olur. Gönder kontrolü alanla aynı satırda, dikey hizada durur. Enter gönderir, Shift+Enter satır kırar. Kalıcı bir biçim çubuğu ikinci satır açmaz.
- Thread başlığı düz tek satırlık alan olarak kalır. Thread gövdesi aynı zengin alanı kullanır; üstünde küçük bir biçim çubuğu olabilir. Bu gövdede Enter satır kırar, gönder ayrı kontroldedir.
- Gönderilen `body` markdown string olarak kalır. Mevcut uzunluk kuralları bu string'e uygulanır: sohbet ve yanıt 1–4000, thread gövdesi en fazla 4000 ve boşsa gönderilmez. Başlık 1–120 düz metin kalır.
- Akış, thread kökü ve yanıtlar gövdeyi ayrı bir renderer ile basar. Her mesaj için bir editör açılmaz. İzinli küme: kalın, italik, satır içi kod, kod bloğu, link, madde listesi, numaralı liste, satır kırılımı. Başlık, tablo, alıntı, görsel ve ham HTML yazılmaz ve yapı olarak basılmaz.
- Kayıtlı düz metin olduğu gibi okunur. Küme dışı markdown metin olarak kalır. Link yalnız `http`, `https` ve `mailto` açar. Renderer gövdedeki HTML'i çalıştırmaz.
- Mention, mention bildirimi, görsel veya dosya yükleme, mesaj düzenleme ve silme, ortak düzenleme bu değişikliğin dışındadır.

## Capabilities

### New Capabilities

- `message-composer`: Sohbet ve thread gövdesinde sınırlı markdown yazılması, aynı string'in gönderilmesi ve akışta sanitize edilerek basılması.

### Modified Capabilities

- Yok. `room-messages` gövdeyi kırpılmış string olarak tutmaya devam eder; sunucu markdown yorumlamaz. `realtime-room-events` aynı mesaj gövdesini taşır. `panel-feedback` gönderim başarısındaki kısa onayda kalır.

## Impact

- `apps/panel`: `MessageComposer`, `ThreadComposer`, `MessageStream`, `ThreadCard`. `en` / `tr` metinleri. Yeni editör bağımlılığı. Akıştaki düz `NText` gövde basımı kalkar.
- API, Prisma ve `@abinest/contracts` değişmez. Yeni tablo, kolon veya migration yoktur.
- `design.md` bu akışın diyagramını içermelidir: iki composer yoğunluğu, tek alan, markdown string, ayrı renderer.
- Sürmekte olan `panel-directory-shell` composer'ı düz textarea ve gövdeyi düz metin olarak yazar. Bu değişiklik o ekran davranışının yerine geçer; o change'in spec dosyası burada düzenlenmez.
