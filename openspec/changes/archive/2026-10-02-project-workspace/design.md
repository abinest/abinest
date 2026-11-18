# Design

## Context

`README.md` describes the repo as a SaaS boilerplate and GitHub template. Most of it is brand rename and `apps/web` steps. There is no `apps/web` in the repo. The product decision is in `proposal.md`. This change only changes that text.

## Goals / Non-Goals

**Goals:**

- The README describes abinest as a project workspace.
- Local setup (env, migrate, `pnpm dev`) stays.
- The template derivation section is removed.

**Non-Goals:**

- Changes to API, panel, schema, contracts or Bruno.
- A new behavior spec.

## Decisions

### README skeleton

1. Product: projects, members, channels and chat.
2. Stack and repo layout. No `apps/web` line.
3. Local run and script table.
4. Surface that works today: sign-up, sign-in, session, panel shell. The product behavior is not in the API yet; one sentence says so.
5. Env files, Docker/release and a short note on `@abinest/contracts`.

Alternative: make the README only a product story. Developer setup would be lost; rejected.

### Language

The README stays in Turkish. The English-comments rule does not apply to this file.

## Risks / Trade-offs

- [The README describes behavior not yet exposed] → The same page says the API does not expose that behavior yet.
- [The old `ARCHITECTURE.md` is still the boilerplate plan] → The README does not point to it as the product source.

## Migration Plan

Only one file changes. Rollback means putting the previous README text back.

## Open Questions

None.
