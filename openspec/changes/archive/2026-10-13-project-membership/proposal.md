# Proposal

## Why

Giriş yapmış kullanıcı panele giriyor ama proje açamıyor. Ürün, işin proje içinde dönmesini ve içeriğin yalnızca üyelere görünmesini anlatıyor; şemada proje ve üyelik yok. Davet, kanal, zaman kaydı ve poker bu zemine oturacak. İlk dilim, kullanıcının proje oluşturup kendi üyeliklerini yönetmesidir.

## What Changes

- Giriş yapmış herhangi bir kullanıcı proje oluşturur. Ad zorunludur, açıklama opsiyoneldir. Sistem slug üretir; istemci slug gönderemez. Ad güncellenince slug yeniden üretilir. Yalnızca açıklama değişince slug durur.
- Oluşturan kişi o projenin ilk üyesidir ve üyelik rolü `ADMIN` olur. Üyelik rolleri `ADMIN` ve `MEMBER`dir. Bu dilimde `MEMBER` kimseye atanmaz.
- Kullanıcı yalnızca üye olduğu projeleri listeler, slug ile açar, üyelik `ADMIN` ise ad ve açıklamayı günceller ve projeyi siler. Üye olmayan biri var olan bir projeyi göremez: yanıt, proje yokmuş gibi `404` olur.
- Platform rolü `ADMIN` ile üyelik rolü `ADMIN` ayrıdır. Platform admini üye değilse projeyi görmez ve yönetmez.
- Panelde her giriş yapmış kullanıcı için proje listesi, oluşturma ekranı ve proje sayfası vardır. Oluşturma `/projects/new` rotasındadır. Liste bu formu taşımaz. Slug `new` oluşturma adresine ayrılmıştır; bu ada düşen proje `new-2` alır.
- Davet, üye yönetimi, rol değiştirme, kanal, sohbet, zaman kaydı ve poker bu değişikliğin dışındadır.

## Capabilities

### New Capabilities

- `project-membership`: Giriş yapmış kullanıcının proje oluşturması, sistemin addan slug üretmesi, ad değişince slug'ın yenilenmesi, oluşturanın `ADMIN` üyelik alması ve üyenin listeleme, açma, güncelleme ve silme yapması.

### Modified Capabilities

- Yok. `admin-users` platform kullanıcı yönetimini, `runtime-seed` açılıştaki ilk admini tanımlar. İkisi de proje üyeliği gereksinimlerini değiştirmez.

## Impact

- `@app/contracts`: proje ve üyelik şemaları, cursor liste, create/update gövdeleri, proje hata kodları.
- `apps/api`: Prisma `Project` ve `Membership`, projects modülü (`POST /api/v1/projects`, `GET /api/v1/projects`, `GET /api/v1/projects/:slug`, `PATCH /api/v1/projects/:slug`, `DELETE /api/v1/projects/:slug`), Bruno koleksiyonu.
- `apps/panel`: proje listesi ve proje sayfası, sidebar girişi, `en` / `tr` metinleri. Panel Naive UI kullanır.
- Platform kullanıcı yönetimi, auth ve runtime seed değişmez.
