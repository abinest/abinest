---
"@abinest/contracts": patch
"@abinest/plugin-sdk-server": patch
"@abinest/plugin-sdk-panel": patch
"@abinest/cli": patch
---

Move package tests out of `src/` into a mirrored `test/` directory. Builds now use `tsconfig.build.json` and emit only runtime output to `dist/`, so `files` no longer needs spec exclusions. Published tarball contents are unchanged.
