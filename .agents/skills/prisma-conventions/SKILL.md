---
name: prisma-conventions
description: How the API uses Prisma and how schema changes become migrations, in apps/api. Use when editing apps/api/prisma/schema.prisma, adding or changing a migration, or writing database queries in API services. Does not decide whether a migration is safe for running instances (migration-safety) or cover the rest of the API conventions (api-conventions).
---

# Prisma and migrations

## Access

- Access the database only through the injected `PrismaService`; never instantiate `PrismaClient` directly. Prisma 7 connects through the `PrismaPg` driver adapter using `config.databaseUrl`.
- The generated client in `src/generated/prisma` is ignored by git and lint. Never edit it; regenerate it with `pnpm --filter @abinest/api db:generate`.

## Queries

- Prefer the Prisma Client query API. Do not use `$queryRaw` or `$executeRaw` when `findMany`, `create`, `update`, `upsert`, `delete`, `groupBy`, `aggregate`, relations or an interactive transaction can express the query.
- Raw SQL is a last resort for queries Prisma cannot express (row locks such as `FOR UPDATE`, window functions, Postgres-specific operators). Use a parameterized tagged template, keep the statement narrow, and add a short comment stating why the client API is insufficient. Never interpolate untrusted input into the SQL string.

## Schema

- Ids use `@default(cuid())`. Add `updatedAt` where meaningful. Ownership relations use `onDelete: Cascade`. Add `@@index` for hot lookups beyond foreign keys.
- `prisma-lint` (`apps/api/.prismalintrc.json`) enforces naming, `@@map` snake_case tables, `createdAt`, field order and foreign-key indexes; Prettier formats `.prisma`. Both run in `pnpm lint` and `pnpm format`.
- After changing `schema.prisma`: create a migration (below), regenerate the client, and keep `prisma-lint` passing.
- Before and after creating a migration, check it with the `migration-safety` skill: instances apply it unattended on their existing data.

## Migrations: create-only, never apply, never hand-edit

- The only way to add or change migration SQL is the create-only script:
  `pnpm --filter @abinest/api db:create-migration -- --name <name>`
- Never create or write migration files by hand (`prisma/migrations/**/migration.sql`, folders).
- Never edit a migration that already exists, including one the create-only script just produced. Warnings (drift, destructive change, rename detected) do not authorize editing `migration.sql`. Fix the schema and generate a new migration.
- Never apply migrations. Do not run `db:migrate`, `db:deploy`, `db:push`, `db:reset`, or raw `prisma migrate dev`, `prisma migrate deploy` or `prisma db push`. A hook blocks these commands and edits under `prisma/migrations/` and `src/generated/prisma/`.
- **Exception, `pg_trgm` only:** a migration that adds GIN trigram indexes (`gin_trgm_ops`) needs `CREATE EXTENSION IF NOT EXISTS pg_trgm;` as its first line, because Prisma 7 create-only cannot emit extension enablement. The hook blocks the agent from adding it: ask the user to add exactly that line by hand. No other hand edits, no data SQL, no other extensions.
