# Spec Delta

## ADDED Requirements

### Requirement: Abinest bundler commands are independent of Prisma
`abinest build`, `abinest watch` and `abinest pack` MUST NOT invoke the Prisma CLI, whether or not `prisma/schema.prisma` exists. Generating the Prisma client is the plugin author's responsibility and MUST happen before these commands run. `abinest watch` MUST NOT rebuild, warn or otherwise react to changes under `prisma/`. `abinest migrate --create-only` is not a bundler command and keeps using the Prisma CLI.

#### Scenario: Build with a Prisma schema present
- **WHEN** `abinest build` runs in a plugin root that contains `prisma/schema.prisma`
- **THEN** no Prisma CLI process is started and `dist/index.js` is written from the sources as they are

#### Scenario: Build without a generated client
- **WHEN** `abinest build` runs and `src/index.ts` imports generated Prisma client code that has not been generated
- **THEN** the build fails with the bundler's module resolution error and does not run `prisma generate`

#### Scenario: Watch ignores schema edits
- **WHEN** `abinest watch` is running and `prisma/schema.prisma` changes
- **THEN** no Prisma CLI process is started and no rebuild or warning is produced

#### Scenario: Pack does not generate
- **WHEN** `abinest pack` runs in a plugin root that contains `prisma/schema.prisma`
- **THEN** no Prisma CLI process is started and the archive is written from the freshly bundled `dist/`
