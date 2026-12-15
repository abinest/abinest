---
name: typescript-conventions
description: Where TypeScript types live and how they are named and shaped across the abinest monorepo: contracts versus local types, Zod inference, file grouping and package boundaries. Use when adding, moving or reviewing types, schemas or DTOs in any package under apps/ or packages/. Does not repeat what ESLint already enforces.
---

# TypeScript and types

ESLint enforces `any`, inline type imports, import order, `console`, floating promises, `prefer-const`, `object-shorthand`, `eqeqeq` and unused variables (prefix with `_` to keep one). Rely on it; this skill covers what it cannot see.

## Where a type lives

- **Shared across packages → `@abinest/contracts`.** Anything crossing a boundary (HTTP bodies and responses, plugin worker messages, realtime event payloads) is defined there, as a Zod schema when it is validated at runtime.
- **Business-specific → the package that owns it** (`apps/api`, `apps/panel`, `plugin-sdk-*`, ...).
- **Promote on the second consumer.** Keep a type local until another package needs it, then move it to contracts. Never import across apps: `panel` must not import from `api`, and the reverse.
- **One-off types** (a single function's options or props) stay in the file that uses them.

## Grouping

- One file per domain: all `messages` types in one file, all `plugins` types in one file. Local: `<domain>.types.ts` (for example `messages.types.ts`). Contracts: `<domain>.schema.ts`.
- No catch-all files (`types.ts`, `interfaces.ts`, `common.ts`). Genuinely shared primitives (pagination, ids) get a named domain file such as `pagination.ts`.
- If domain A needs a type from domain B, import it from B; never redeclare it. No import cycles between domain type files.

## Zod and naming

- Infer, do not duplicate: `export type Message = z.infer<typeof MessageSchema>`. Never hand-write an interface next to a schema. Use `z.input` and `z.output` when they differ.
- Schema `MessageSchema`, type `Message`. Request and response shapes: `CreateMessageInput`, `MessageDto`. No `I` prefix and no `Type` suffix.
- Derive instead of copying fields: `Pick`, `Omit`, `Partial`, `z.infer`.

## Style

- `type` for data shapes and unions; `interface` only for shapes a consumer extends or implements (for example SDK classes).
- Prefer string-literal unions or `as const` objects over `enum`. For Prisma enums, re-export or map; do not redeclare.
- At boundaries take `unknown` and parse it with Zod. A type assertion (`as`) needs a comment explaining why it is safe.
- Use the framework logger (Nest `Logger` in the API) rather than `console.warn` or `console.error`.

## Boundaries

- Prisma types never leave the API. Map them to contract types in `*.mapper.ts`.
- The panel takes API response types from contracts; component prop types stay in the component.
- SDK packages export only what plugin authors need, from a single `index.ts`. Changing an exported type is a breaking change and needs a changeset.
