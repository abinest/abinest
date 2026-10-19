# Proposal

## Why

Giriş yapmış kullanıcı workspace ve odaları API dizininden okuyabiliyor, panel ise hâlâ düz bir menü. Sohbet, özel oda, grup ve thread aynı kabukta açılmadığı sürece dizin bir liste olarak kalır ve mesaj uçları ekrana bağlanmaz.

## What Changes

- Uygulama kabuğu sol dizini ve üstte bir arama kutusunu gösterir. Arama kutusu görünür; yazılan metin dizini süzmez, rota değiştirmez ve bir API çağırmaz.
- Sol dizin `GET /directory` ağacını basar: proje, workspace, thread ve sohbet odaları, ardından özel odalar ve gruplar. `hiddenAt` dolu özel ve grup odaları ağaçta görünmez.
- Proje ve workspace satırı yalnızca dalı açar veya kapatır. Proje admini aynı satırdaki `+` ile çalışma alanı veya oda oluşturur. Oda satırı `/rooms/:roomId` açar.
- Dashboard, Projeler, Zaman ve platform adminiyse Kullanıcılar ağacın altında kalır ve bugünkü rotalarını açar. Dar ekranda sol sütun çekmeceye iner.
- Sağ taraf `NLayoutContent` içindeki aktif rotadır. Her sayfa kendi başlığını ve leading linklerini basar.
- `CHAT`, `PRIVATE` ve `GROUP` aynı düz akışı kullanır. Sözleşmedeki `ANNOUNCEMENT` oda panelde thread odasıdır; bir thread `/rooms/:roomId/messages/:messageId` rotasında okunur ve cevaplanır.
- Okunmamış işareti, `lastReadAt` yazması, mesaj araması ve canlı güncelleme bu değişikliğin dışındadır.

## Capabilities

### New Capabilities

- `panel-directory-shell`: Giriş yapmış kullanıcının dizin kabuğu, etkisiz arama kutusu, rota başına sayfa yerleşimi ve oda türüne göre mesaj ekranı.

### Modified Capabilities

- Yok. `weekly-time-entry`, `project-membership` ve `admin-users` navigasyon girdileri ve rotaları aynı kalır. `workspace-rooms` ve `room-messages` HTTP sözleşmesi değişmez. `panel-feedback` mesaj yazmalarına da uygulanır.

## Impact

- `apps/panel`: uygulama kabuğu, dizin, oda rotaları, mesaj akışı ve thread ekranları. `en` / `tr` metinleri. Mevcut sayfa rotaları korunur.
- API, Prisma ve `@app/contracts` bu değişiklikte değişmez. Panel mevcut dizin ve mesaj uçlarını kullanır.
