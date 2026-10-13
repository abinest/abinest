# Proposal

## Why

Üye, projede haftanın hangi işine ne kadar süre ayırdığını yazamıyor. Ürün zaman kaydını sayaçsız, işe veya karta bağlı olmayan bir giriş olarak anlatıyor; şemada ve panelde bunun karşılığı yok. Proje üyeliği duruyor, bu yüzden kayıt şimdi o üyeliğin üstüne oturabilir.

## What Changes

- Üye, `/time` ekranında seçili haftanın ızgarasını görür. Satır bir işin adıdır ve o üyeye, o haftaya aittir. Kolonlar Pazar–Cumartesi'dir. Hücre o günün saatidir. Boş hücre kayıt değildir. Hafta, Naive hafta seçicisinin seçtiği pazar günüdür; sorgu pazartesi olmak zorunda değildir.
- Hafta tek seferde kaydedilir. Kayıt, çağıranın o haftadaki satırlarını gönderilen hale getirir. Gövdede olmayan kendi satırı silinir. Başka bir üyenin satırı bu istekle değişmez.
- Taslak sunucudaki haftadan farklıyken sayfa kaydedilmemiş değişiklik uyarısı gösterir. Hafta değiştirmek veya ekrandan çıkmak taslağı düşürecekse onay sorar. Vazgeçince taslak kalır.
- Üye yalnızca kendi ızgarasını görür ve yazar. Proje üyelik rolü `ADMIN` olan kişi, o haftada satırı olan diğer üyelerin ızgaralarını salt okunur görür. Başkasının satırını değiştiremez. Üye olmayan kişi `404` alır. Platform rolü üyelik olmadan bu ekranı açmaz.
- Sayaç, davet, üye listesi, kanal, kart ve poker bu değişikliğin dışındadır. İş adı haftalar arasında taşınan ayrı bir kayıt değildir.

## Capabilities

### New Capabilities

- `weekly-time-entry`: Üyenin proje haftasında iş satırlarına Pazar–Cumartesi süresi yazması, haftayı tek seferde kaydetmesi, kaydedilmemiş taslağın uyarılması ve proje admininin diğer üyelerin satırlarını salt okunur görmesi.

### Modified Capabilities

- Yok. `project-membership` proje oluşturma ve üyelik rolünü tanımlar; zaman kaydı o rolü kullanır, proje gereksinimlerini değiştirmez. `admin-users` ve `runtime-seed` bu davranışı kapsamaz.

## Impact

- `@app/contracts`: haftalık ızgara şeması ve kaydetme gövdesi. Süre ve hafta hataları mevcut `VALIDATION_FAILED` kodunu, üyelik kapısı mevcut `PROJECT_NOT_FOUND` kodunu kullanır.
- `apps/api`: zaman satırı ve gün hücresi, üyelik kontrolüyle okuma ve çağıranın haftasını değiştiren yazma, Bruno koleksiyonu.
- `apps/panel`: `/projects/:slug/time`, hafta seçici, ızgara, tek kaydetme, kaydedilmemiş değişiklik uyarısı ve çıkış onayı, `en` / `tr` metinleri. Yazma geri bildirimi mevcut panel kuralına uyar: buton yüklenir, hata sayfa akışında kalır, başarı tek onay mesajıdır.
- Davet, üye yönetimi, kanal, sohbet ve poker değişmez.
