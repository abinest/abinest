# Proposal

## Why

Plugin host development’ta `dist/index.js` izleyip process’i öldürmeden `stop` + `start` (`migrate: false`) yapıyor. Bu in-process recycle Nest boot graph’ı ile kavga eder ve host’a `fs.watch` yükler. Watch host’tan çıkar; dist ancak API process yeniden başlayınca yüklenir. Nest’i plugin kaynağına bağlayan restart DX bu değişikliğin dışında, ayrı bir işte ele alınacak.

## What Changes

- `PluginHost` ve `PluginsService` içindeki development file watch, debounce, in-process recycle ve `closeWatchers` kaldırılır. Host yalnızca boot reconcile ve admin PATCH `start`/`stop` yapar.
- `abitrack watch` yalnızca `src` → ESM `dist/index.js` rebuild eder; host’a signal, stamp veya touch göndermez.
- API `dev` / `start:debug` / production `start` plugin dosyası izlemez. `nest start --watch` yalnızca `apps/api/src` (ve mevcut mail assets).
- **Hot reload does not migrate** kalkar: `migrate: false` recycle path’i silinir. Sonraki process start boot kurallarını kullanır (`storage` true ise `db.migrate` true).
- Veritabanı değişmez. HTTP, Prisma modelleri, contracts, panel yok.

Kapsam dışı: Nest process’ini plugin `src`/`dist` değişince yeniden başlatmak (`node --watch-path`, nest assets, chokidar wrapper, stamp). Kök `pnpm dev`’e `@app/plugin-hello` eklemek.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `plugins`: Host dist izlemez ve in-process recycle yapmaz. `abitrack watch` yalnızca bundle üretir.

## Impact

- `apps/api`: host/service watch API’si ve testleri.
- `packages/plugin-bundler`: davranış değişmez (build-only watch); host notify eklenmez.
- Panel, Bruno, Prisma, contracts yok.
