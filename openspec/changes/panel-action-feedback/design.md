# Design

## Context

`NMessageProvider` `App.vue` içinde `RouterView`'ı sarar. Yazma hataları `useErrorToast.show` ile `message.error` açar. Liste ve detay okumaları hatayı sayfada `NText` ile basar; metin `messageFor` üzerinden `errors.<code>` olur. Gönderen butonlar `:loading` taşır. Başarılı yazmalar mesaj basmaz. `auth.store` çıkış hatasını yutar ve `useMessage` çağrılamaz: provider'ın dışında bir store'dur. Bkz. proposal.md ve `specs/panel-feedback/spec.md`.

## Goals / Non-Goals

**Goals:**

- Başarı onayı, rota değişse de görünen `useMessage().success` olsun.
- Yazma hatası, okuma hatasıyla aynı sayfa akışında `NText` olsun.
- Yeni composable eklenmesin. Panel kuralı aynı ayrımı yazsın.

**Non-Goals:**

- `NNotification`, yükleme çubuğu veya başarı metnini formun içine almak.
- Okuma, alan doğrulaması, tema ve dil için yeni geri bildirim.
- Çıkış isteğinin hatasını yüzeye çıkarmak.

## Decisions

### İki kanal

Süren yazma, başlatan kontrolün `:loading` halidir. Giriş ve kayıt mevcut `submitting` ref'ini kullanır. Çıkışta hesap butonu, `logout` bitene kadar `:loading` olur.

Hata, yazmayı başlatan formun veya listenin içinde `NText type="error"` olur. Metin `messageFor(error)` ile gelir. Ham sunucu metni yazılmaz. Proje sayfasında güncelleme ve silme ayrı ref tutar; her biri kendi kontrolünün yanında durur. Yeni deneme başlarken ve başarıda ilgili ref temizlenir.

Başarı, view veya `UserMenu` setup'ında `useMessage().success(t(key))` olur. Anahtar işlemi adlandırır: `auth.signedIn`, `auth.signedUp`, `auth.signedOut`, `projects.created`, `projects.saved`, `projects.deleted`, `users.saved`. `en` ve `tr` birlikte eklenir. Süre Naive varsayılanıdır. Çağrı, navigasyondan önce veya sonra olabilir; provider `RouterView` dışında olduğu için mesaj kalır.

Alternatif: başarıyı da `NText` yapmak. Kaynak sayfa kapanınca metin gider. Alternatif: `message.loading`. Buton zaten meşgul durumu gösterir. Alternatif: `useFeedback` sarmalayıcısı. `useMessage` doğrudan yeterli.

### `useErrorToast`

`show` kalkar. `messageFor` kalır ve `useErrorMessage` adını alır. Liste ve detay okumaları aynı yardımcıyı kullanır. Yüzen hata API'si kalmaz.

Store başarı veya hata basmaz. Çıkış başarısı `UserMenu` içindedir, `logout()` döndükten sonra. `logout` hâlâ hatayı yutar.

### Panel kuralı

`.cursor/rules/panel.mdc` UI bölümüne ilke eklenir: yazma sürerken kontrol meşgul, hata sayfa akışında `NText` ve `errors.<code>`, başarı `useMessage().success` ve işlemi adlandıran i18n anahtarı. Okuma, alan doğrulaması, tema ve dil bu mesajı üretmez. Yeni composable yok.

## Risks / Trade-offs

- [Giriş sonrası başarı mesajı hedef ekranda da görünür] → Spec bunu ister. Provider dışarıda olduğu için mesaj rota ile birlikte gider.
- [Proje sayfasında iki yazma aynı anda hata basabilir] → Ayrı ref ve ayrı `NText`. Biri başarıya geçince yalnız kendi hatası temizlenir.
- [`useMessage` provider dışında çağrılırsa Naive hata verir] → Yalnızca `App.vue` altındaki setup çağırır. Store'a taşınmaz.

## Migration Plan

Panel sürümü yeter. API ve sözleşme değişmez. Geri alma, bu değişikliğin panel diff'ini geri almaktır.
