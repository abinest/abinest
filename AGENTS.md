<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# abinest

Self-hosted project workspace with chat, notifications and a plugin system. See `README.md` for the overview and `CONTRIBUTING.md` for setup.

## Stack

- **Monorepo:** pnpm workspaces + Turborepo. Node >= 22, pnpm >= 10.
- **API:** NestJS + Prisma (PostgreSQL). **Panel:** Vue 3 SPA (Vite + Naive UI).
- **Contracts:** Zod-first shared types in `@abinest/contracts` (single source of truth).

## Layout

- `apps/`: deployable apps (`api`, `panel`).
- `packages/`: shared code (`contracts`, `logger`, `eslint-config`, `tsconfig`, `cli`, `plugin-sdk-server`, `plugin-sdk-panel`, `api-baseline`).
- `plugins/`: workspace slot for plugin packages (empty in this repo).
- `openspec/`: behaviour specs and changes.
- `bruno/`, `infra/docker/`, `.github/workflows/`.

## Conventions

- Mechanical rules live in ESLint, prisma-lint and Prettier; rely on them.
- Cross-package deps use `workspace:*`. Add new deps with the package manager, never hand-edit versions.
- A dep that more than one package uses is `catalog:` in each `package.json`, with its version in `pnpm-workspace.yaml`. Add one with `pnpm --filter <package> add --save-catalog <dep>`. `peerDependencies` keep their own ranges; `api:check` compares them.
- Run tasks through Turbo/pnpm scripts (`pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`), not per-app ad-hoc commands.
- Never commit secrets; only `.env.example` is tracked.
- Comments are in English and explain only why; the `code-comments` skill has the full rules.

### Skills

Before writing or reviewing code in an area, load its skill from `.agents/skills/` (`.claude/skills` links there):

| Area | Skill |
| --- | --- |
| `apps/api/src`, `apps/api/test`, API endpoints, `bruno/` | `api-conventions` |
| `apps/api/prisma`, database queries | `prisma-conventions` |
| `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations` | `migration-safety` |
| `apps/panel` | `panel-conventions` |
| Types, schemas and DTOs in any package | `typescript-conventions` |

Organization-wide skills come from the `abinest` plugin in `abinest/ai-marketplace`: `code-comments` for every change, `check-docs-impact` before every pull request, `review-conventions` to check a diff against these rules.

### Hooks

Claude Code runs the scripts in `scripts/agent-hooks/`. They block commands that apply migrations or reset the database and edits to `apps/api/prisma/migrations/` and `apps/api/src/generated/prisma/`, format and lint every edited file, and log which skills load to `.claude/skill-usage.jsonl`.

## Cloud Agent

The saved environment already has Node (satisfies `engines.node` `>=22.19`), pnpm `10.32.1` from the root `packageManager` field, and PostgreSQL 16.

- Postgres listens on `127.0.0.1:5432`. Role, database, and password are `abinest`. `apps/api/.env` is gitignored and created by install/start. It includes `DATABASE_URL`, a dev-only `APP_SECRET`, and `ADMIN_EMAIL` / `ADMIN_PASSWORD`. The API seed throws on an empty user table when those admin variables are missing. The env schema rejects `admin@localhost`; the bootstrap address is `admin@example.com` / `local-dev-admin-password`.
- `@abinest/contracts` and `@abinest/logger` resolve from gitignored `dist/`. Install builds both. `pnpm api:dev` cannot start until that build exists.
- Start applies committed migrations with `pnpm --filter @abinest/api db:deploy`. That is `prisma migrate deploy` and does not prompt. `db:migrate` is `prisma migrate dev` and is the wrong command for this boot path.
- Dev servers: tmux session `abinest-api` (port 3000) and `abinest-panel` (Vite on port 5173, host `0.0.0.0`). Storage uses the filesystem driver (`apps/api/data/storage`), and realtime Redis stays off. After `pnpm build`, the API watcher can crash looking for `dist/main` because the production emit is `dist/src/main.js`. Restarting the API session removes `apps/api/dist` and lets `nest start --watch` compile again.
- In-app notifications are always on and need no setup. Redis is optional: with `REDIS_URL` unset the API delivers notifications itself, once; with it set they go through a BullMQ queue with retries.
- Mail has no environment variables. It stays off until an admin sets it in the panel under Settings > Email (for Mailpit, host `localhost`, port `1025`).
- Root `pnpm lint` walks `.cursor` and `.github` skill scripts and is not the package lint. Package lint is `pnpm exec turbo run lint`.
