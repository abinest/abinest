<p align="center"><img src=".github/assets/logo.svg" height="72" alt="abinest"></p>
<h1 align="center">abinest</h1>
<p align="center">Self-hosted project workspace with chat, notifications and a plugin system.</p>
<p align="center">
  <a href="https://github.com/abinest/abinest/actions/workflows/ci.yml"><img src="https://github.com/abinest/abinest/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/abinest/abinest/actions/workflows/release.yml"><img src="https://github.com/abinest/abinest/actions/workflows/release.yml/badge.svg" alt="Release"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License"></a>
  &nbsp;·&nbsp;
  <a href="https://abinest.dev/">Documentation</a>
</p>

A signed-in user opens a project, invites others with a link, and the work happens inside that project. Only members can see its content. You run abinest on your own infrastructure.

## Features

- **Projects and members.** The person who opens a project is its first administrator. Others join through a time-limited link.
- **Rooms.** Announcement rooms with threaded replies, chat rooms, and private and group conversations.
- **Rich messages.** Limited markdown, `@mentions`, quoted replies and file attachments.
- **Notifications.** An in-app inbox with live updates, and optional email.
- **Search.** One search across people, messages, rooms and files.
- **Plugins.** Add routes, slash commands and panel UI with the plugin SDKs, and install releases from a registry.

## Quick start

To run abinest, follow the [self-hosting guide](https://abinest.dev/self-hosting/requirements). To work on this repository:

```bash
pnpm install
cp apps/api/.env.example apps/api/.env       # set DATABASE_URL and APP_SECRET
pnpm --filter @abinest/api db:generate && pnpm --filter @abinest/api db:migrate
pnpm dev                                     # API :3000, panel :5173
```

Requires Node `>= 22.19`, pnpm `>= 10` and a local PostgreSQL. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full setup.

## Repository layout

```
apps/
  api/                  NestJS API (Prisma, mail, storage, notifications, plugin host)
  panel/                Vue 3 panel
packages/
  contracts/            Zod schemas, ErrorCode, pagination envelopes
  logger/               Pino wrapper
  plugin-sdk-server/    SDK for a plugin's server entry
  plugin-sdk-panel/     SDK for a plugin's panel entry
  cli/                  `abinest` command: build, watch, pack
  api-baseline/         Checks SDK types against the last release
  eslint-config/        Shared ESLint config
  tsconfig/             Shared TypeScript config
infra/docker/           Dockerfiles, Compose file and Swarm stack
openspec/               Behaviour specs
bruno/                  API collection
```

## Tech stack

| Layer         | Technology                                              |
| ------------- | ------------------------------------------------------- |
| Monorepo      | pnpm workspaces + Turborepo                             |
| API           | NestJS + Prisma (PostgreSQL)                            |
| Panel         | Vue 3 SPA (Vite + Naive UI)                             |
| Contracts     | Zod-first `@abinest/contracts` (single source of truth) |
| Queue / cache | Redis + BullMQ                                          |
| Storage       | Local filesystem or S3-compatible (MinIO / AWS S3)      |
| Mail          | SMTP + MJML                                             |
| Logging       | Pino (`@abinest/logger`)                                |
| CI / release  | GitHub Actions + Changesets + GHCR                      |

## Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md) to get started and [RELEASING.md](./RELEASING.md) for how releases are cut. Report security issues as described in [SECURITY.md](./SECURITY.md).

## License

[Apache-2.0](./LICENSE)
