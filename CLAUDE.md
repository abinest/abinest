
# abinest — Project Overview

SaaS boilerplate monorepo. See `ARCHITECTURE.md` for the full plan and decision log.

## Stack
- **Monorepo:** pnpm workspaces + Turborepo. Node >= 22, pnpm >= 10.
- **API:** NestJS + Prisma (PostgreSQL). **Panel:** Vue 3 SPA (Vite + Naive UI).
- **Contracts:** Zod-first shared types in `@abinest/contracts` (single source of truth).

## Layout
- `apps/` — deployable apps (`api`, `panel`).
- `packages/` — shared code (`contracts`, `logger`, `eslint-config`, `tsconfig`, `cli`, `plugin-sdk-server`, `plugin-sdk-panel`).
- `plugins/` — plugins (e.g. `hello`).
- `bruno/`, `infra/docker/`, `.github/workflows/`.
- Path-scoped agent rules: `.claude/rules/` (Claude Code) mirrors `.cursor/rules/` (Cursor) — keep them in sync.

## Conventions
- **Comments in English**, even though discussion/prose may be in another language.
- Do NOT add comments that narrate the code. Comment only non-obvious intent, trade-offs or constraints.
- Cross-package deps use `workspace:*`. Add new deps with the package manager, never hand-edit versions.
- Run tasks through Turbo/pnpm scripts (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`),
  not per-app ad-hoc commands.
- Never commit secrets; only `.env.example` is tracked.

## Agent environment

@AGENTS.md
