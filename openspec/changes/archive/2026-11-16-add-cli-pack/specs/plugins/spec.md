# Spec Delta

## ADDED Requirements

### Requirement: Abinest build bundles the server entry with its dependencies
`abinest build` MUST bundle `src/index.ts` and every package it imports, including `@abinest/plugin-sdk-server`, into ESM `dist/index.js`. Only Node.js built-in modules MUST stay external. CommonJS code inside the bundle MUST be able to call `require`, `__filename`, and `__dirname`. The build MUST emit an external source map `dist/index.js.map` and MUST NOT minify.

#### Scenario: Only built-ins stay external
- **WHEN** `abinest build` runs in hello
- **THEN** every static and dynamic import specifier left in `dist/index.js` is a Node.js built-in module

#### Scenario: Bundle loads without node_modules
- **WHEN** hello's `dist/index.js` is copied alone into an empty directory with no `node_modules` above it and imported
- **THEN** the import succeeds and its default export has a `start` function

#### Scenario: Bundled Prisma client reaches the database driver
- **WHEN** the copied hello bundle creates its Prisma client with a database URL and runs a query
- **THEN** the query reaches the database connection step and does not fail with a module resolution or dynamic `require` error

#### Scenario: Source map is emitted
- **WHEN** `abinest build` runs in hello
- **THEN** `dist/index.js.map` exists and `dist/index.js` ends with a `sourceMappingURL` comment that points to it

#### Scenario: Watch uses the same bundle rules
- **WHEN** `abinest watch` writes `dist/index.js` in hello
- **THEN** the only external imports in it are Node.js built-in modules
