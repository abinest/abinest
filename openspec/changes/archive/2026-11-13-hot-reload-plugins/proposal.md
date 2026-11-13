# Proposal

## Why

Plugin geliştirirken her `dist/index.js` değişikliğinden sonra API'yi elle yeniden başlatmak gerekiyor. `run-plugins-in-worker-threads` change'i plugin'i kendi worker'ına koydu: yeni worker temiz bir modül kaydıyla açılır, eski `import()` cache sorunu ve `?t=` hack'i kalmadı. Böylece `terminate` + yeniden başlatma ucuz ve güvenli hale geldi ve hot reload'ın önündeki teknik engel kalktı. Şimdi geliştirme döngüsünü kısaltmanın zamanı.

## What Changes

- API tarafında yeni bir `PluginWatcher` (chokidar) her keşfedilen plugin'in `dist/index.js` ve `plugin.json` dosyalarını izler. Değişiklikte plugin başına debounce'lanır ve `PluginsService.reload(pluginId)` çağrılır.
- `PluginsService.reload` plugin başına seri çalışır: `enabled` değilse hiçbir şey yapmaz; aksi halde mevcut worker'ı durdurur, manifest'i diskten yeniden okur, persona'yı günceller ve yeni worker'ı başlatır. Reload sırasında bekleyen ek olaylar tek bir sonraki reload'a birleşir.
- Reload'da `db.migrate` her zaman **false** geçilir. Plugin şeması `storage` true ise `CREATE SCHEMA IF NOT EXISTS` ile yine garanti edilir, ancak plugin `start` içinde migration çalıştırmaz. Yeni bir migration'ı uygulamak için API'yi yeniden başlatmak ya da plugin'i PATCH ile kapatıp açmak gerekir (bu yollar `migrate: true` kullanmaya devam eder).
- Watcher yalnızca geliştirmede **varsayılan olarak açıktır**: yeni `PLUGINS_WATCH` env'i (boolean) varsayılanı `NODE_ENV === "development"` iken true, `production` ve `test` iken false'tur; açıkça verilen değer her ortamda önceliklidir. Kapalıyken `chokidar` hiç yüklenmez.
- Bozuk bir build reload'ı başarısız bırakırsa plugin `running: false` kalır, `enabled` değişmez, hata loglanır; bir sonraki dosya değişikliği yeniden dener. Eski sürüm korunmaz (stop-then-start).
- `pnpm dev` değişmez: yalnızca API ve panel çalışır. Plugin source'unu izlemek isteyen geliştirici ilgili plugin klasöründe `pnpm dev` (`abitrack watch`) çalıştırır; `abitrack watch` yalnızca `dist`'i yeniden yazar ve host'a sinyal göndermez.
- `chokidar` (v4+) `apps/api` bağımlılığı olarak `pnpm add` ile eklenir.

Veritabanı değişmez: Prisma modeli, migration veya veri işi yok. HTTP yüzeyi, panel ve Bruno etkilenmez.

Kapsam dışı: kesintisiz (blue/green) swap, reload sırasında devam eden isteklerin korunması, bozuk build'de son çalışan sürümü tutma, yeni plugin klasörü ekleme/silme algılama, reload için admin API'si, `abitrack watch`'un host'a bildirim göndermesi.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `plugins`: "Host does not recycle plugins on dist change" ve "API scripts do not watch plugin files" requirement'ları tersine çevrilir (dev'de izleme ve reload açık, prod/test'te kapalı); "Plugin schema is created then migrated before start" requirement'ına reload'da `db.migrate` false kuralı eklenir; `PLUGINS_WATCH` config'i tanımlanır.

## Impact

- `apps/api/src/plugins`: yeni `plugin-watcher.ts`, `plugin-host.ts` (`launch` için migrate seçeneği), `plugins.service.ts` (`reload`), `plugins.module.ts`/`plugin-host.module.ts` wiring, ilgili spec'ler ve `plugin-host.test.ts`.
- `apps/api/src/config`: `env.schema.ts` (`PLUGINS_WATCH`), `app-config.service.ts`, `.env.example`.
- Bağımlılık: `chokidar` (yalnızca `apps/api`).
- `ARCHITECTURE.md`: hot reload notu ("Hot reload ayrı iş" ifadesi güncellenir).
- Bağımlı change: `run-plugins-in-worker-threads` (henüz arşivlenmedi). Onun "otomatik yeniden başlatma yok" kuralı çökme sonrası otomatik restart içindir; dosya değişimiyle tetiklenen reload bu kuralı bozmaz.
- `@app/plugin-sdk-server`, `@app/plugin-bundler`, `plugins/hello`, panel, Bruno, Prisma: değişmez.
