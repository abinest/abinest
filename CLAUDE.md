
# abinest — Project Overview

Self-hosted project workspace with chat, notifications and a plugin system. See `README.md` for the overview and `CONTRIBUTING.md` for setup.

## Stack
- **Monorepo:** pnpm workspaces + Turborepo. Node >= 22, pnpm >= 10.
- **API:** NestJS + Prisma (PostgreSQL). **Panel:** Vue 3 SPA (Vite + Naive UI).
- **Contracts:** Zod-first shared types in `@abinest/contracts` (single source of truth).

## Layout
- `apps/` — deployable apps (`api`, `panel`).
- `packages/` — shared code (`contracts`, `logger`, `eslint-config`, `tsconfig`, `cli`, `plugin-sdk-server`, `plugin-sdk-panel`).
- `plugins/` — workspace slot for plugin packages (empty in this repo).
- `openspec/` — behaviour specs and changes.
- `bruno/`, `infra/docker/`, `.github/workflows/`.

## Conventions
- **Comments in English**, even though discussion/prose may be in another language.
- Do NOT add comments that narrate the code. Comment only non-obvious intent, trade-offs or constraints.
- Cross-package deps use `workspace:*`. Add new deps with the package manager, never hand-edit versions.
- Run tasks through Turbo/pnpm scripts (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`),
  not per-app ad-hoc commands.
- Never commit secrets; only `.env.example` is tracked.

## Agent environment

@AGENTS.md
