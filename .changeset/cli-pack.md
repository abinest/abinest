---
"@abinest/cli": minor
---

Add `abinest pack [--out <dir>]`, which writes a deterministic `<id>-<version>.tgz` plugin archive and a `sha256sum`-compatible `.tgz.sha256` file after building the plugin (default output: `out/`). `abinest build` and `abinest watch` now bundle all dependencies of the server entry into `dist/index.js` (only Node.js built-ins stay external), so the bundle runs without `node_modules`.
