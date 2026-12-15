---
name: migration-safety
description: Decide whether a Prisma schema change and its migration are safe for self-hosted instances that upgrade unattended, and how to split or complete a change that is not. Use when planning a change to apps/api/prisma/schema.prisma, after generating a migration, or when reviewing a diff that adds a folder under apps/api/prisma/migrations/. Does not cover how to create migrations, apply them or write queries (prisma-conventions).
---

# Migration safety

Every instance applies pending migrations on its own when the API container starts (`prisma migrate deploy` in `infra/docker/api/docker-entrypoint.sh`). Nobody watches it, and the database may be years old. That has three consequences:

- **A failed migration stops the instance.** Prisma marks it failed and applies nothing more until an admin resolves it by hand, so the API does not boot.
- **Old code runs against the new schema.** Swarm updates with `order: start-first`, so the previous release keeps serving while the new task migrates. A failed update rolls the image back but not the database.
- **Prisma names every column in its queries.** Code from before a column was dropped or renamed fails on every query of that model.

A clean run on the local database proves little. It is small, written only by current code, and often empty. Judge each change against data that the oldest supported release could have written: NULLs where today's code never leaves one, duplicates, enum values no longer used.

## 1. Classify the change

Do this before running `db:create-migration`, and again on the generated `migration.sql`.

| Change | One release? | Safe way |
| --- | --- | --- |
| New table, nullable column, column with `@default`, new index | Yes | Nothing extra. An index on a large table (`messages`, `files`) blocks writes while it builds; say so in the report. |
| New enum value | Yes | Old code may meet rows with a value it does not know during the update window. Fine unless old code would crash on them. |
| Required column on an existing table | Only with `@default` | Without one the migration fails on every instance that has rows. If the value depends on other data, add a data step (step 3). |
| Make a column required | Only with a data step | Fill the NULLs in the same migration, before `SET NOT NULL`. If the previous release still writes NULL, make it required one release later. |
| New unique constraint, or a foreign key on an existing column | Only if existing data cannot break it | Otherwise add a data step that removes duplicates or orphans, or ask the user. |
| Drop a column, table or enum type | No: two releases | See below. |
| Rename a column or table | No | Rename only in code with `@map` / `@@map`. A real rename is add, copy, then drop in a later release. Prisma writes a rename as drop and add, which loses the data. |
| Remove an enum value | No: two releases | Release N stops writing it and moves existing rows to another value (data step). Release N+1 removes it. The migration fails if any row still holds it. |
| Change a column's type | Only if it widens (`VARCHAR(n)` to `TEXT`, `INT` to `BIGINT`) | Otherwise treat it as add a new column, copy, then drop in a later release. |

**Two releases** means two published versions, not two commits. Releases go out monthly, so the second half usually waits a month.

- Release N: the code stops reading and writing the column. Make the field optional and mark it `@ignore` (`@@ignore` for a whole model), so the column stays but Prisma no longer selects it. Do not just delete the field from `schema.prisma` and skip the migration: the schema then drifts from the migration history, and the next unrelated migration quietly picks up the `DROP`.
- Release N+1: remove the field; the migration drops the column.

Instances may skip releases, so an instance can go from N-1 straight to N+1 and run both migrations before any N code has started. Make the N+1 migration hold on its own: repeat a backfill before the constraint that needs it, instead of relying on N's code to have filled the column.

When you split a change, offer to open an issue for the N+1 half in the next milestone (`create-issue` skill), so that it is not forgotten.

## 2. Read the generated migration

After `db:create-migration`, read `migration.sql` and the warnings the command printed. Each warning maps to a row above:

- "All the data in the column will be lost": a drop or a rename.
- "Added the required column ... without a default value": a required column.
- "A unique constraint covering the columns ... will be added": duplicates.

A warning never authorizes editing the file (`prisma-conventions`). Change the schema, split the change, or add a data step.

The migration must hold only the change you made. A statement you did not ask for, usually a `DROP`, means the schema had drifted before your change: stop and show it to the user.

## 3. Data steps

Some changes need SQL that Prisma does not write: a backfill, a deduplication, moving rows off an enum value. Agents cannot write migration files (a hook blocks it), so stop and give the user what to add by hand:

- the migration folder and the statement it goes after
- the exact SQL
- one line on why it is needed and which value it picks

Write SQL that holds on old, messy data:

- One set-based statement per step (`UPDATE ... WHERE ...`). No loops.
- Safe to run again after a partial failure: the `WHERE` clause skips rows that are already done.
- When the old data does not say which value is right, pick the one that keeps the old behavior or grants less access. For example, `UPDATE "users" SET "emailVerified" = true` marked existing users as verified, so the upgrade did not lock them out.
- Never delete user data to make a constraint fit. Ask the user first.

## 4. Report

For a change you planned or a migration you reviewed, list each risky statement:

- `path:line` of the statement, or the schema field
- what fails or breaks, and on which instances
- the fix: `@default`, a data step, or a split across releases

End with a line for the release notes if admins must know something, such as a long index build or a rollback that now needs the backup. `check-docs-impact` decides whether `self-hosting/upgrading.md` needs it. If a table or column is dropped or renamed, also say that the demo instance's seed for that release must be checked, since it is kept outside this repository.

If every change is safe in one release, say so in one line.
