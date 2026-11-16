# @abinest/cli

## 0.2.0

### Minor Changes

- c79caa7: Add `abinest pack [--out <dir>]`, which writes a deterministic `<id>-<version>.tgz` plugin archive and a `sha256sum`-compatible `.tgz.sha256` file after building the plugin (default output: `out/`). `abinest build` and `abinest watch` now bundle all dependencies of the server entry into `dist/index.js` (only Node.js built-ins stay external), so the bundle runs without `node_modules`.
- f41f794: Add runtime panel plugin UI: new `@abinest/plugin-sdk-panel` package, `ui` manifest flag, `abinest build`/`watch` panel entry (`dist/ui.js`, Vue SFC support), and the `plugins/ui` listing contract.

### Patch Changes

- Updated dependencies [f41f794]
  - @abinest/plugin-sdk-server@0.2.0
  - @abinest/logger@0.2.0

## 0.1.0

### Minor Changes

- b424d46: Initial release of abinest. The shared packages (`@abinest/contracts`, `@abinest/logger`, `@abinest/plugin-sdk-server`, `@abinest/cli`, `@abinest/eslint-config`, `@abinest/tsconfig`) are published to GitHub Packages, and the `api` and `panel` images to GHCR.

### Patch Changes

- Updated dependencies [b424d46]
  - @abinest/logger@0.1.0
  - @abinest/plugin-sdk-server@0.1.0
