---
"@abinest/api": patch
"@abinest/panel": patch
"@abinest/api-baseline": patch
"@abinest/cli": patch
"@abinest/contracts": patch
"@abinest/eslint-config": patch
"@abinest/logger": patch
"@abinest/plugin-sdk-panel": patch
"@abinest/plugin-sdk-server": patch
---

Dependencies that more than one workspace package uses, such as `zod`, `vue` and `typescript`, now take their version from one pnpm catalog in `pnpm-workspace.yaml`.

- The published packages still list real version ranges, and this change does not alter them. The peer dependencies of the plugin SDKs stay the same.
- `@types/node` goes from 24 to 22 to match the Node.js version abinest runs on.
- Nothing changes at run time.
- No database migration.
