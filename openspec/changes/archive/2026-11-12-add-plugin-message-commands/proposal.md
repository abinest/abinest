# Proposal

## Why

Sunucu eklentileri yalnızca HTTP route kaydedebiliyor; oda mesajına bakıp cevap yazamıyor. Slash komut (`/hello`) ve persona ile yazılan bot mesajı, eklentiyi sohbetin içine alır.

## What Changes

- `plugin.json` isteğe bağlı `persona: { name }` alır. Varsa boot/install upsert’ta `UserRole.BOT` bir User oluşur ve `PluginInstall.personaUserId` ile bağlanır. Disable bu User’ı silmez.
- Host `app.commands.register({ name, handle })` tutar. Çakışan komut adı `start`’ı düşürür (`routes.register` gibi).
- `CHAT` / `GROUP` create commit olduktan sonra, yazar BOT değilse ve body kayıtlı `/komut` ise yalnız o plugin handle çalışır. `POST` hemen kullanıcı mesajını döner; plugin cevabı ayrı `Message` + `message.created` olur. Handle/send hatası `201`’i bozmaz.
- `app.messages.send({ roomId, body })` persona ister; host üyeliksiz, yetkili yazma ile `CHAT` / `GROUP`’a yazar. BOT mesajı komut tetiklemez.
- Hello: persona + `/hello` + `send`. Mevcut `/ping` durur.
- **Veritabanı:** Prisma `UserRole` değer `BOT`; `PluginInstall.personaUserId` opsiyonel unique FK → `User`. `User` reverse relation. Migration create-only; backfill yok (sonraki reconcile persona’yı bağlar). Delta spec her şema alanını sayar.
- Contracts `userRoleSchema` `USER` | `ADMIN` kalır; BOT API’de rol olarak görünmez.

Kapsam dışı: genel `onCreated` dinleyici, composer `/` picker, `PRIVATE` / `ANNOUNCEMENT` komut, panel UI, ephemeral cevap, komut metnini yutmak, sandbox, KV.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `plugins`: Manifest persona, BOT User, komut registry, `messages.send`, hello kanıtı. `PluginInstall` yeni kolon; User plugin ilişkisi.
- `room-messages`: `CHAT` / `GROUP` post sonrası komut dispatch; plugin `send` gerçek mesaj; BOT yazar komut tetiklemez.
- `auth-session`: `BOT` oturum alamaz (login `AUTH_INVALID_CREDENTIALS`).
- `admin-users`: Liste/get/update `BOT` satırlarını insan hesap gibi göstermez; rol `BOT` atanamaz.
- `runtime-seed`: Admin bootstrap “boş tablo”yu `USER`/`ADMIN` yokluğu olarak sayar; yalnız BOT satırı admin seed’i atlamaz.

## Impact

- Prisma: `UserRole.BOT`, `plugin_installs.persona_user_id`. design.md host/komut/send akışını Mermaid ile gösterir.
- `@abinest/plugin-sdk-server`: komut registry, AppCtx `commands` / `messages.send`.
- `apps/api`: reconcile persona, MessagesService hook, privileged send, login/admin/seed BOT kuralları.
- `plugins/hello`: persona + `/hello`.
- Panel, yeni HTTP uç, Bruno yok (mevcut `POST` mesaj sözleşmesi değişmez).
