# Proposal

## Why

Plugin'ler bugün API process'inde `import()` ile yüklenir; `handle` fonksiyonları Nest'in event loop'unda doğrudan çalışır. Bir plugin'in senkron döngüsü API'yi dondurur, bellek sızıntısı API'yi OOM ile düşürür, `process.exit()` veya yakalanmayan bir hata tüm process'i öldürebilir. Plugin sayısı ve capability listesi büyümeden, hata izolasyonunu host'a koymanın zamanı şimdi: plugin başına bir `worker_threads` worker'ı, plugin'in çökmesini ve takılmasını API'den ayırır.

Bu change bir **hata izolasyonu** sağlar, güvenlik sınırı sağlamaz: worker aynı process'te çalışır ve `fs`, `process.env`, `child_process` erişimi sürer. Hot reload ayrı bir change'in konusudur; bu change plugin başına worker'ı kurarak onun yolunu açar ama reload eklemez.

## What Changes

- `PluginHost` plugin'i `import()` ile yüklemeyi bırakır; her çalışan plugin için ayrı bir `worker_threads` worker'ı başlatır. Plugin `dist/index.js` worker içinde yüklenir, `start`/`stop` ve tüm `handle` çağrıları worker'da çalışır.
- Host ile worker arasındaki iletişim **birpc** üzerinden iki yönlü RPC ile yapılır: host `start`/`stop`/`invoke`/`ping` çağırır; worker `log` ve `messages.send` çağırır.
- Route ve command kayıtları worker'da `start` boyunca **buffer'lanır**; `start` başarıyla dönünce host hepsini atomik olarak doğrular ve registry'lere yazar. Tek bir kayıt geçersizse (duplicate, `public` non-GET, geçersiz path, geçersiz command adı) hiçbiri kaydedilmez, `start` başarısız sayılır ve worker sonlandırılır. `@abinest/plugin-sdk-server` yüzeyi ve plugin yazarının gördüğü `PluginAppCtx` değişmez.
- Registry'lerdeki `handle` artık worker'a yönlenen bir proxy'dir. Gateway ve command listener çağrı biçimi aynı kalır.
- Worker ölümü (hata, OOM, `process.exit`, kilitlenme) yalnızca o plugin'i `running: false` yapar: kayıtlar temizlenir, bekleyen çağrılar reddedilir, `enabled` değişmez, **otomatik yeniden başlatma yoktur**.
- Route `invoke` zaman aşımı `504` `PLUGIN_TIMEOUT` döner ve worker'ı öldürmez. Event loop'u kilitlenen worker, periyodik liveness ping'inin cevapsız kalmasıyla sonlandırılır.
- `stop`: worker'a `stop` çağrılır (zaman aşımıyla), ardından worker her durumda `terminate()` edilir. `?t=Date.now()` cache-bust hack'i kalkar.
- Host config'e `PLUGIN_*` env değişkenleri eklenir (start/stop/invoke zaman aşımı, ping aralığı ve kaçırma sınırı, worker `maxOldGenerationSizeMb`), hepsi varsayılanlı.
- `ErrorCode.PLUGIN_TIMEOUT` (504) contracts'a eklenir.
- Worker entry, protokol tipleri ve supervisor `apps/api/src/plugins/` altında yaşar; SDK'ya worker veya birpc bilgisi girmez. Worker entry Nest/Prisma/config import etmez; config `workerData` ile geçer.
- `plugin-host.test.ts` worker'ı gerçekten başlatacak şekilde yeniden yazılır.

Veritabanı değişmez: Prisma modeli, migration veya veri işi yok. Panel ve Bruno etkilenmez (HTTP yüzeyi aynı; `PLUGIN_TIMEOUT` yalnızca yeni bir hata cevabı).

Kapsam dışı: hot reload / worker respawn, otomatik restart politikası, güvenlik sandbox'ı veya izin modeli, child process / ağ transport'u, worker havuzu.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `plugins`: Plugin'ler API process'inde `import()` ile değil, plugin başına worker thread'de çalışır. Kayıt atomik olur; worker çökmesi, OOM, zaman aşımı ve liveness davranışı ile `PLUGIN_TIMEOUT` eklenir; yeni `PLUGIN_*` host config'i tanımlanır.

## Impact

- `apps/api/src/plugins`: `plugin-host.ts` (supervisor'a delege), yeni supervisor, worker entry ve protokol dosyaları, `plugin-gateway.controller.ts` ve `plugin-message-command.listener.ts` (timeout/hata eşleme), `plugin-host.test.ts` ve ilgili spec'ler.
- `apps/api/src/config`: `env.schema.ts`, `app-config.service.ts`, `.env.example`.
- `packages/contracts`: `ErrorCode.PLUGIN_TIMEOUT` ve HTTP status eşlemesi.
- Bağımlılık: `birpc` (yalnızca `apps/api`), `pnpm add` ile.
- Build/test: worker entry'nin `nest build` çıktısında ve `test:plugin-host` (ts-node) altında bulunabilmesi.
- `@abinest/plugin-sdk-server`, `@abinest/cli`, `plugins/hello`, panel, Bruno, Prisma: değişmez.
