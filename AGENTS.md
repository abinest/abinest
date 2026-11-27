<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## Cloud Agent

The saved environment already has Node (satisfies `engines.node` `>=22.19`), pnpm `10.32.1` from the root `packageManager` field, and PostgreSQL 16.

- Postgres listens on `127.0.0.1:5432`. Role, database, and password are `abinest`. `apps/api/.env` is gitignored and created by install/start. It includes `DATABASE_URL`, a dev-only `JWT_ACCESS_SECRET`, and `ADMIN_EMAIL` / `ADMIN_PASSWORD`. The API seed throws on an empty user table when those admin variables are missing. The env schema rejects `admin@localhost`; the bootstrap address is `admin@example.com` / `local-dev-admin-password`.
- `@abinest/contracts` and `@abinest/logger` resolve from gitignored `dist/`. Install builds both. `pnpm api:dev` cannot start until that build exists.
- Start applies committed migrations with `pnpm --filter @abinest/api db:deploy`. That is `prisma migrate deploy` and does not prompt. `db:migrate` is `prisma migrate dev` and is the wrong command for this boot path.
- Dev servers: tmux session `abinest-api` (port 3000) and `abinest-panel` (Vite on port 5173, host `0.0.0.0`). Storage uses the filesystem driver (`apps/api/data/storage`), and realtime Redis stays off. After `pnpm build`, the API watcher can crash looking for `dist/main` because the production emit is `dist/src/main.js`. Restarting the API session removes `apps/api/dist` and lets `nest start --watch` compile again.
- In-app notifications are always on and need no setup. Redis is optional: with `REDIS_URL` unset the API delivers notifications itself, once; with it set they go through a BullMQ queue with retries.
- Mail has no environment variables. It stays off until an admin sets it in the panel under Settings > Email (for Mailpit, host `localhost`, port `1025`). Saving a secret setting, such as the SMTP password or the plugin registry token, needs `SETTINGS_ENCRYPTION_KEY` (at least 32 characters) in `apps/api/.env`.
- Root `pnpm lint` walks `.cursor` and `.github` skill scripts and is not the package lint. Package lint is `pnpm exec turbo run lint`.
