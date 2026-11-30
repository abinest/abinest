# @abinest/api

The abinest API. It holds the data and the rules, serves the panel, pushes live updates and hosts plugins.

- NestJS with Zod validation and RFC 7807 `problem+json` errors, using the shared `ErrorCode` from `@abinest/contracts`.
- PostgreSQL through Prisma.
- Session cookie authentication with CSRF protection. Platform roles are `USER` and `ADMIN`.
- In-app notifications, optionally emailed, delivered through a BullMQ queue when Redis is configured. Mail (SMTP) is set up in the panel.
- Files, attachments and avatars are stored on the local filesystem by default, or in an S3-compatible bucket with `STORAGE_DRIVER=s3`.
- A plugin host that runs each plugin in its own worker thread.

## Develop

From the repository root:

```bash
pnpm api:dev                          # http://localhost:3000
pnpm --filter @abinest/api test       # unit, integration and plugin host tests
pnpm --filter @abinest/api test:e2e
pnpm --filter @abinest/api db:seed    # optional sample data
```

Set up the environment and database first, see [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Configuration

Copy [`.env.example`](./.env.example) to `.env`. The schema is `src/config/env.schema.ts`: the API validates every variable when it starts and stops with a list of the problems. The [environment variable reference](https://abinest.github.io/docs/reference/environment-variables) describes each one.

## Layout

```
src/
  auth/ users/ preferences/        accounts, sessions, profiles
  projects/ workspaces/ rooms/     projects, membership, rooms
  messages/ files/ search/         messages, attachments, search
  notification/ realtime/          notifications, Socket.IO gateway
  mail/ storage/ image-process/    mail, file storage, images
  plugins/                         plugin host, registry client, installer
  config/ prisma/ common/ seed/    infrastructure and startup seeding
prisma/                            schema and migrations
test/                              mirrors src/
```

Migrations are created with `pnpm --filter @abinest/api db:create-migration -- --name <name>`.

## API collection

The [Bruno](../../bruno) collection at the repository root mirrors the endpoints. Update the matching request when you change one.

## Docker

The application image is built from [`infra/docker/api/Dockerfile`](../../infra/docker/api/Dockerfile). On start it applies pending migrations, then runs the API.

The API serves the panel from `public/` in its package root, which the image fills with the panel build. Without a build there, as in development, it serves no panel. It also proxies LiveKit signaling under `/livekit` when voice calls are configured.

## License

[Apache-2.0](../../LICENSE)
