# Proposal

## Why

Sohbet composer'ı gönderince taslağı siler, istek bitince `MessageStream` aynı alanı bir kez daha siler. İstek sürerken yazılan metin kaybolur. Gönder düğmesi de bu sırada kilitli kalır. Aynı çift silme thread kökü ve thread yanıtında da vardır.

## What Changes

- Geçerli bir sohbet gövdesi, thread başlığı veya thread yanıtı gönderilince composer o taslağı bir kez temizler ve kayıt hemen akışta görünür. İstek bitince composer'a tekrar yazılmaz.
- Yükleme, başarı ve hata composer'da değil, satırın saat etiketinin yanında durur. Hata satırı çevrilmiş hata kodunu ve yeniden gönder kontrolünü gösterir. Satırı düşüren bir vazgeç kontrolü yoktur. Hatalı kayıt yenilemede durur; çıkış onu da siler.
- Aynı odada tek istek yoldadır. Hata kuyruğu tutmaz. Farklı odalar birbirini beklemez. Oda değişince kutu durur.
- Sohbet gönderimi, thread kökü ve thread yanıtı gönder düğmesini meşgul etmez, formda yazma hatası basmaz ve kısa ömürlü başarı onayı göstermez. Satırdaki belirteç bu üç yazmanın geri bildirimidir.
- Uygulamanın kontrol akışı `design.md` içindeki diyagramda durur. Bu diyagram olmadan değişiklik uygulanmaz.

## Capabilities

### New Capabilities

- `message-outbox`: Oturum boyunca bellekte duran giden kutu; sohbet, thread kökü ve thread yanıtını sıraya koyar, satırda yükleme / başarı / hata gösterir ve hatalıyı yeniden gönderir.

### Modified Capabilities

- `message-composer`: Gönderim sırasında gönder düğmesi meşgul kalmaz. Taslak yalnız gönderildiği anda temizlenir.
- `panel-directory-shell`: Sohbet akışı ile thread kökü ve yanıtı, gönderimi kutuya bırakır. Başarı onayı ve formdaki yazma hatası bu üç yazmadan kalkar.
- `panel-feedback`: Bu üç yazma, meşgul kontrol, formdaki yazma hatası ve kısa ömürlü başarı onayı kurallarının dışındadır. Belirteç satırdadır.

## Impact

- `apps/panel`: yeni Pinia `outbox` store; `MessageStream.vue`, `ThreadList.vue`, `ThreadCard.vue`, `MessageComposer.vue`, `ThreadComposer.vue`, `useRealtimeRooms.ts`, `en.ts` ve `tr.ts`. Çıkış kutuyu boşaltır.
- API, `@abinest/contracts`, Prisma ve Bruno değişmez. Yeni tablo, alan veya migration yoktur.
- `room-messages` ve `realtime-room-events` aynı kalır. Canlı olay hâlâ aynı mesaj id'siyle tek kopya üretir; kutunun eşlemesi `message-outbox` içindedir.
