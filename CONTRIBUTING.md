# Contributing

This guide covers working on the abinest monorepo. For using abinest, see the [documentation](https://abinest.dev/).

## Requirements

- Node `>= 22.19` and pnpm `>= 10`
- PostgreSQL running locally. Redis, MinIO and Mailpit are optional.

## Set up

```bash
pnpm install

cp apps/api/.env.example apps/api/.env
```

In `apps/api/.env`, set a real `DATABASE_URL` and a random `APP_SECRET` of at least 32 characters (`openssl rand -base64 48`). On an empty database the API also needs `ADMIN_EMAIL` and `ADMIN_PASSWORD` to create the first administrator.

Uploaded files are stored in `apps/api/data/storage`. To test the S3 driver, use the `STORAGE_*` values listed at the top of [`infra/docker/dev/docker-compose.yml`](infra/docker/dev/docker-compose.yml). In-app notifications are always on, and `REDIS_URL` optionally puts their delivery on a queue. Mail starts off and has no environment variables: sign in as an administrator and set it up under Settings > Email, with host `localhost` and port `1025` for Mailpit.

Prepare the database:

```bash
pnpm --filter @abinest/api db:generate
pnpm --filter @abinest/api db:migrate
pnpm --filter @abinest/api db:seed   # optional
```

## Run

```bash
pnpm dev          # API on :3000 and panel on :5173

pnpm api:dev      # API only
pnpm panel:dev    # panel only; Vite proxies /api, /socket.io and /livekit to the API
```

## Scripts

Run tasks through the root scripts, not per-app ad-hoc commands.

| Command                             | Description                           |
| ----------------------------------- | ------------------------------------- |
| `pnpm lint` / `pnpm lint:fix`       | Prisma lint and ESLint                |
| `pnpm exec turbo run lint`          | Lint every package                    |
| `pnpm format` / `pnpm format:check` | Prettier                              |
| `pnpm typecheck`                    | Type-check every package              |
| `pnpm test`                         | Run every package's tests             |
| `pnpm build`                        | Build all packages and apps           |
| `pnpm changeset`                    | Add a changeset                       |
| `pnpm changeset:version`            | Apply changesets (version, CHANGELOG, plugin API baselines) |

A pre-commit hook runs ESLint on staged files.

## Conventions

- **Contracts first.** Request and response shapes are Zod schemas in `@abinest/contracts`. Add a new DTO there first. The API and panel derive their types from it.
- **Comments are in English** and explain intent, trade-offs or constraints. Do not narrate the code.
- **User-visible text goes through i18n.**
- **Dependencies.** Cross-package dependencies use `workspace:*`. Add new dependencies with the package manager rather than editing versions by hand.
- **Shared dependencies.** When more than one package uses a dependency, its version lives in the `catalog` of `pnpm-workspace.yaml` and each `package.json` says `catalog:`. To add one, run `pnpm --filter <package> add --save-catalog <dependency>`. To change its version, edit the catalog and run `pnpm install`. Peer dependencies are not in the catalog and keep their own ranges.
- **Secrets are never committed.** Only `.env.example` files are tracked.
- **Endpoints and the API collection.** The Bruno collection in `bruno/` mirrors the API. Add or update the matching request when you change an endpoint.
- **Migrations.** Create them with `pnpm --filter @abinest/api db:create-migration -- --name <name>` and never edit a generated migration.

## Coding agents

Instructions for coding agents are in `AGENTS.md`; `CLAUDE.md` imports it. Area conventions are skills in `.agents/skills/`, and `AGENTS.md` lists which one covers which part of the code.

With Claude Code, install the organization's plugin once. The repository settings already enable it, and it adds the comment rules, the docs check and a convention review:

```bash
claude plugin install abinest@abinest --scope project
```

The repository settings also register hooks from `scripts/agent-hooks/`. They block commands that apply migrations, and they format and lint every file the agent edits.

## Specs

Behaviour is specified with OpenSpec. Current specs are in `openspec/specs/`, one folder per capability. A change to behaviour goes through a change in `openspec/changes/`, which is archived when it is done.

## Tools

Install these on your own machine. Their skill files are not committed to this repository.

- **OpenSpec** runs the spec workflow above. Install it from the [OpenSpec installation guide](https://openspec.dev/docs/installation). Project settings are in `openspec/config.yaml`.
- **Impeccable** is used for panel design work. The product and visual context it reads is in `apps/panel/PRODUCT.md`, `apps/panel/DESIGN.md` and `apps/panel/.impeccable/`.

## Documentation

User-facing documentation lives in the separate `abinest/docs` repository. When you change behaviour that affects self-hosters or plugin developers, update the matching page there, or open an issue.

## Pull requests

- Keep the change focused, and make sure `pnpm exec turbo run lint`, `pnpm typecheck` and `pnpm test` pass.
- Add a changeset when you change a published package under `packages/`.
- Releases are cut by maintainers, see [RELEASING.md](./RELEASING.md).

## License

By contributing you agree that your contribution is licensed under the [Apache License 2.0](./LICENSE).
