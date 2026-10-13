# Proposal

## Why

Kullanıcı bir yazma işlemi bitirdiğinde sonucunu göremiyor. Proje kaydetme ve kullanıcı düzenleme sayfada kalıyor ve sessiz başarıyor; oluşturma, silme, giriş ve kayıt yalnızca rota değiştiriyor. Hata ise formun yanında durmak yerine yüzen bir mesaj olarak açılıyor. İşlem sürerken butonun yükleme hali zaten var. Eksik olan, başarının kısa bir onayı ve hatanın sayfa akışında kalmasıdır.

## What Changes

- Kullanıcının başlattığı başarılı API yazmaları `useMessage().success` ile aktif dilde, işlemi adlandıran bir metin gösterir. Yeni bir geri bildirim composable'ı eklenmez.
- Aynı yazmalar hata verince çevrilmiş hata kodu, formun veya listenin akışında, sorgu hatalarının durduğu yerde görünür. Hata için mesaj veya bildirim kullanılmaz.
- İşlem sürerken geri bildirim, gönderen butonun yükleme halidir.
- Mevcut yazmalar bu kurala çekilir: giriş, kayıt, çıkış, proje oluşturma, proje güncelleme, proje silme, kullanıcı güncelleme.
- Panel kuralı aynı ilkeyi yazar. Böylece sonraki ekranlar sessiz başarı veya yüzen hata ile çıkmaz.
- Sayfa sorgusunun yüklenmesi ve hatası sayfada kalır. Alan doğrulaması alanda kalır. Tema ve dil değişimi başarı mesajı üretmez.
- Çıkış isteği bugünkü gibi en iyi çabayla kalır: sunucu hatası yutulur, yerel oturum kapanınca başarı mesajı gösterilir.

## Capabilities

### New Capabilities

- `panel-feedback`: Kullanıcının başlattığı API yazmalarında buton yüklemesi, sayfa akışındaki çevrilmiş hata ve `useMessage` başarı onayı.

### Modified Capabilities

- Yok. `admin-users` son admin hatasında çevrilmiş metin göstermeyi ister; kanalı söylemez. Sayfa akışındaki metin bu gereksinimi karşılar. `runtime-seed` panel geri bildirimini tanımlamaz.

## Impact

- `apps/panel`: giriş, kayıt, çıkış, proje oluşturma, proje detayı ve kullanıcı detayı. `en` / `tr` başarı metinleri. `useErrorToast` içindeki yüzen hata çağrısı yazma hatalarında kullanılmaz.
- `.cursor/rules/panel.mdc`: yazma işlemi geri bildirimi ilkesi.
- API, sözleşmeler ve sorgu listelerinin mevcut satır içi yükleme/hata düzeni değişmez.
