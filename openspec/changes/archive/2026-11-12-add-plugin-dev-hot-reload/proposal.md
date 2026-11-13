# Proposal

## Why

Plugin host `dist/index.js`’i bir kez import edip ESM cache’te tutuyor; `@abinest/cli` yalnızca tek seferlik `abinest build` biliyor. Geliştirici kaynağı kaydedince ne dist yenileniyor ne de çalışan process yeni handle’ı görüyor. Lokal DX için `PLUGINS_DIR` ile first-party kökün dışına çıkıldığında Nest watch da o klasörü görmüyor.

## What Changes

- `@abinest/cli` `abinest watch` komutu ekler: `src/index.ts` → ESM `dist/index.js` (mevcut `abinest build` ile aynı esbuild sözleşmesi).
- `PluginHost` her `start`’ta `loaded` cache’ini atar ve `dist/index.js`’i query-string cache-bust ile yeniden import eder. Disable/enable de güncel dist’i alır.
- `NODE_ENV=development` iken host, `PLUGINS_DIR` altındaki enabled plugin’lerin `dist/index.js` değişimini izler; değişince o plugin’i process’i öldürmeden `stop` + `start` ile recycle eder. Production ve test izlemez.
- `PLUGINS_DIR` zaten var; bu change onu lokal geliştirme kaçışı olarak belgeler (parent dizin, plugin kökü değil). Yeni env yok.
- `plugins/hello` `dev` script’i `abinest watch` olur. Kök `pnpm dev` filter’ına hello eklenmez.

Kapsam dışı: Nest `--watch` / `watchAssets`, symlink keşfi, runtime’da yeni klasör upsert, admin panel UI, publish/registry, sandbox, UI SDK.

Veritabanı değişmez.

## Capabilities

### New Capabilities

- Yok.

### Modified Capabilities

- `plugins`: Development’ta dist değişince in-process recycle; `start` her seferinde diskteki entry’yi yeniden yükler; `abinest watch` dist üretir. `PLUGINS_DIR` override’ı first-party kökün yerine geçer.

## Impact

- `packages/cli`: `abinest watch`, bin usage, unit test.
- `packages/plugin-sdk-server`: host reload / cache-bust import, development file watch, unit test.
- `apps/api`: development’ta host watch’ı bağla; `PLUGINS_DIR` `.env.example` notu. HTTP, Prisma, contracts yok.
- `plugins/hello`: `dev` script.
- Panel, Bruno, Nest CLI watch grafı yok. design.md host recycle akışını Mermaid ile gösterir.
