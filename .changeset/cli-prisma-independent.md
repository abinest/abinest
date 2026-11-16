---
"@abinest/cli": minor
---

**Breaking:** `abinest build`, `abinest watch` and `abinest pack` no longer run `prisma generate`. A plugin whose sources import the generated Prisma client must run `prisma generate` itself before building (for example in its `build` and `dev` scripts). `abinest migrate --create-only` is unchanged.
