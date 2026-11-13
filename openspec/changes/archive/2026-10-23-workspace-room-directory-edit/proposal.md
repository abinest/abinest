# Proposal

## Why

Proje yöneticisi workspace ve oda oluşturabiliyor, adlarını API'den değiştirebiliyor ve odayı mesajlarıyla birlikte silebiliyor. Dizindeki sırayı değiştiremiyor, bir odayı mesajlarını koruyarak kullanımdan alamıyor ve adı panelden düzenleyemiyor. Üyeler de arşivlenmiş bir odayı bulamıyor.

## What Changes

- `Workspace` ve workspace odaları kalıcı bir sıra taşır. Yeni workspace ve yeni oda kendi listesinin sonuna eklenir. Mevcut satırlar bugünkü ada göre sırayla numaralanır.
- Proje yöneticisi, bir proje için açtığı düzenleme modunda workspace'leri proje içinde, odaları da kendi workspace'leri içinde sürükleyerek sıralar. Oda başka workspace'e geçmez.
- Proje yöneticisi aynı modda bir workspace odasını arşivler ve arşiv görünümünden geri açar. Arşiv odayı ve mesajlarını silmez. Arşiv odada yeni mesaj yazılmaz. Geri açılan oda listenin sonuna döner.
- Herkese açık arşiv düğmesi arşiv odaları kendi workspace'lerinin altında gösterir. Üye odayı açar ve eski mesajları okur.
- Ad değiştirme, düzenleme modundaki satırdan açılan bir diyalogda olur. Kayıt bugünkü ad uçlarını kullanır; slug yeniden üretilir, oda türü değişmez.
- Özel ve grup odaları, workspace arşivi ve mevcut sert silme bu değişikliğin dışındadır. Sert silme API'de kalır.

Veri tarafında delta spec'ler şunları tek tek yazar: `Workspace.position`, `Room.position`, `Room.archivedAt`, nullability, varsayılan yokluğu, index'ler, benzersizlik kısıtının olmaması, migration ve ada göre backfill. `design.md` düzenleme modu, arşiv ve sıra akışını bir Mermaid diyagramıyla gösterir.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `workspace-rooms`: Dizin sıra ve arşiv alanlarını taşır. Yönetici sırayı yazar, odayı arşivler ve geri açar. Ad, sıra, arşiv ve geri açma proje üyelerine `directory.changed` yayınlar.
- `room-messages`: Arşivlenmiş bir workspace odasına sohbet, thread kökü ve thread yanıtı yazılmaz.
- `panel-directory-shell`: Dizinin üstündeki arşiv düğmesi, proje satırındaki düzenle düğmesi, sürükleyerek sıralama, arşiv ve geri açma, ad diyaloğu ve arşiv odada yazma yüzeyinin gizlenmesi.

## Impact

- Prisma `Workspace` ve `Room`, bir migration ve mevcut satırlar için sıra backfill'i.
- `@abinest/contracts` dizin şeması, sıra ve arşiv uçları. Mevcut ad güncelleme şemaları kalır.
- `apps/api` workspace ve oda yazmaları, mesaj oluşturma reddi, `directory.changed` yayını.
- `apps/panel` dizin araç çubuğu, proje satırı, sürükleme, ad diyaloğu, `en` / `tr` metinleri. Yeni bağımlılık: `sortablejs`.
- Özel ve grup oda sırası, oda türü ve sert silme davranışı değişmez.
