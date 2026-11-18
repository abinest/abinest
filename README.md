# abinest

An in-project workspace. A signed-in user opens a project, invites others by email, and the work happens inside that project.

```
  Project
    |-- members
    |-- channels --> chat
```

- **Members.** The person who opens the project is the first member. A member invites an email address. Membership starts when the invitation is accepted. Only members can see the content.
- **Channels and chat.** A channel is a room of the project. Messages flow in a channel in chronological order. They are plain text. The author edits and deletes their own messages.

---

## Stack

| Layer         | Technology                                              |
| ------------- | ------------------------------------------------------- |
| Monorepo      | pnpm workspaces + Turborepo                             |
| API           | NestJS + Prisma (PostgreSQL)                            |
| Panel         | Vue 3 SPA (Vite + Naive UI)                             |
| Contracts     | Zod-first `@abinest/contracts` (single source of truth) |
| Queue / cache | Redis + BullMQ                                          |
| Storage       | S3-compatible (MinIO / AWS S3)                          |
| Mail          | SMTP + MJML                                             |
| Logging       | Pino (`@abinest/logger`)                                |
| CI / release  | GitHub Actions + Changesets + GHCR                      |

**Requirements:** Node `>= 22.19`, pnpm `>= 10`.

---

## Repo structure

```
apps/
  api/          NestJS API (+ Prisma, mail, storage, notifications)
  panel/        Vue 3 panel
packages/
  contracts/    Zod schemas, ErrorCode, pagination envelopes
  logger/       Pino wrapper
  eslint-config/
  tsconfig/
infra/docker/   Dockerfiles + Swarm stack
.github/workflows/
bruno/          API collection
```

Package names follow the `@abinest/*` pattern (`@abinest/api`, `@abinest/panel`, …).

---

## Running locally

### 1. Dependencies

```bash
pnpm install
```

### 2. Environment files

```bash
cp apps/api/.env.example apps/api/.env
cp apps/panel/.env.example apps/panel/.env
```

The API `.env` needs a real `DATABASE_URL` and `JWT_ACCESS_SECRET` (≥ 32 characters).
Storage, mail and notification start disabled (`STORAGE_ENABLED`, `MAIL_ENABLED`, `NOTIFICATION_ENABLED`).
Email notifications require both `MAIL_ENABLED=true` and `NOTIFICATION_EMAIL_ENABLED=true`.

Postgres must be running locally. Redis, MinIO and Mailpit are only needed when the related flag is enabled.

### 3. Database

```bash
pnpm --filter @abinest/api db:generate
pnpm --filter @abinest/api db:migrate
# optional:
pnpm --filter @abinest/api db:seed
```

### 4. Development servers

```bash
pnpm dev          # API (http://localhost:3000) + panel (http://localhost:5173)

# or separately
pnpm api:dev      # http://localhost:3000
pnpm panel:dev    # http://localhost:5173  (/api → API proxy)
```

The panel proxies the `/api` path to the API through Vite. `VITE_API_BASE_URL=/api/v1` is for the same-origin flow.

### Common scripts

| Command                             | Description                |
| ----------------------------------- | -------------------------- |
| `pnpm lint` / `pnpm lint:fix`       | ESLint                     |
| `pnpm format` / `pnpm format:check` | Prettier                   |
| `pnpm typecheck`                    | Turbo typecheck            |
| `pnpm test`                         | Turbo test                 |
| `pnpm build`                        | Build all packages         |
| `pnpm changeset`                    | Add a changeset            |
| `pnpm changeset:version`            | Version + CHANGELOG bump   |
| `pnpm release`                      | Tag (`X.Y.Z`) + push       |

---

## Applications

### API (`apps/api`)

- NestJS, Zod validation, RFC 7807 problem+json, shared `ErrorCode`
- Auth: JWT access + refresh rotation (`register`, `login`, `refresh`, `logout`, `me`)
- Platform roles: `USER` | `ADMIN`. In-project authorization is separate and comes with membership
- Storage, mail and notifications are enabled through env
- Env schema: `apps/api/src/config/env.schema.ts`

Bruno collection: `bruno/`.

### Panel (`apps/panel`)

- Sign-in, sign-up and the app shell (sidebar / topbar), light/dark
- Pinia (session, theme) + TanStack Query (server state)
- Runtime config: `/env.js` → `window.__ENV__`
- In dev, Vite proxies `/api`; in prod, nginx uses the same pattern

---

## Environments

| Environment | Purpose                           |
| ----------- | --------------------------------- |
| `dev`       | Local; Mailpit, seed, hot-reload  |
| `staging`   | Prod-like; test keys              |
| `prod`      | Live                              |

Only `.env.example` files are committed to the repo.

- [`apps/api/.env.example`](./apps/api/.env.example)
- [`apps/panel/.env.example`](./apps/panel/.env.example)
- [`infra/docker/swarm/.env.example`](./infra/docker/swarm/.env.example)

---

## Docker and releases

Images: `infra/docker/api/Dockerfile`, `infra/docker/panel/Dockerfile`.

[`.github/workflows/build.yml`](./.github/workflows/build.yml) on `main` builds the changed packages.
Tag flow: `pnpm changeset` → `pnpm changeset:version` → commit → `pnpm release`.
[`.github/workflows/release.yml`](./.github/workflows/release.yml) pushes the `api` and `panel` images to GHCR; it also publishes the packages under `packages/*` to GitHub Packages (if the package versions do not match the tag, the job fails before it starts).

Changesets bumps the `@abinest/*` packages together. The root `package.json` `version` field is the source of the tag.

### Release

1. **Prepare:** `main` is up to date and the working tree is clean. `pnpm exec turbo run lint`, `pnpm typecheck` and `pnpm test` must pass.
2. **Add a changeset:** run `pnpm changeset`, select the changed packages and the bump type (patch / minor / major), and write the summary. Commit the resulting `.changeset/*.md` file. Because the packages are in a single group (`fixed`), they all get the same version.
3. **Bump the version:** run `pnpm changeset:version`. The `packages/*`, `apps/*` and `plugins/*` versions and the `CHANGELOG.md` files are updated.
4. **Sync the root version:** Changesets does not bump the root `package.json` `version` field; set it manually to the same version (`X.Y.Z`). The tag is generated from this field, and the release workflow fails if the package versions do not match the tag.
5. **Commit:** `git commit -am "Release X.Y.Z"`. The working tree must be clean.
6. **Tag and push:** run `pnpm release`. It creates the `X.Y.Z` tag (no leading `v`) and pushes `HEAD` and the tag to `origin`.
7. **Watch the workflow** (GitHub → Actions → Release):
   - `publish-packages`: compares the versions with the tag and publishes the `packages/*` packages to GitHub Packages.
   - `github-release`: after the packages are published, creates the GitHub Release with the `CHANGELOG.md` notes. It does not wait for image approval.
   - `build-and-push`: waits for approval in the `docker-release` environment. Once approved with **Review deployments**, the `api` and `panel` images go to GHCR.
8. **Verify:** check the six packages under Repo → Packages, the `X.Y.Z` release under Releases, and, after approval, the GHCR images.

If something goes wrong: a published package version cannot be overwritten, so ship the fix as a new patch version. Re-running the job is safe; versions that are already published are skipped.

---

## Using the packages

The `packages/*` packages (`@abinest/contracts`, `logger`, `plugin-sdk-server`, `plugin-sdk-panel`, `cli`, `eslint-config`, `tsconfig`) are published to the GitHub Packages npm registry (`https://npm.pkg.github.com`). Because the repo is private, only members of the `abinest` org can access the packages; GitHub Packages asks for a token even for public packages.

1. Create a PAT (classic) with the `read:packages` scope and put it in the `GITHUB_TOKEN` environment variable.
2. Add this to your project's `.npmrc` file:

   ```
   @abinest:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
   ```

3. Install:

   ```bash
   pnpm add @abinest/plugin-sdk-server
   pnpm add @abinest/plugin-sdk-panel   # only for plugins that have a panel UI entry point (`ui: true`)
   pnpm add -D @abinest/cli
   ```

The scope line is required: the `@abinest/cli` dependencies (`@abinest/logger`, etc.) are also resolved from the same registry.

### Building a plugin archive (`abinest pack`)

`abinest build` bundles the server entry (`src/index.ts`) together with its dependencies into a single `dist/index.js`. Only Node.js built-in modules stay external; the bundle runs without `node_modules`. Native addons (`.node`) are not supported. The source map is written as `dist/index.js.map`, and nothing is minified.

`abinest build`, `watch` and `pack` do not call the Prisma CLI. If the plugin source imports a generated Prisma client, the plugin developer runs the `prisma generate --config prisma.config.ts` step before the build (for example at the start of the `build` and `dev` scripts).

`engines.core` and `engines.sdk` are required in `plugin.json`. Both are valid semver ranges (`^0.1.0`, `>=0.1.0 <1.0.0`, `*`). A missing, empty or invalid range gets the manifest rejected: the host skips the plugin, and `abinest build`, `watch` and `pack` fail. The manifest schema is `pluginManifestSchema` in `@abinest/contracts`.

The ranges are enforced:

- **Host (launch):** `engines.core` is checked against the host's `@abinest/api` version, and `engines.sdk` against the `@abinest/plugin-sdk-server` version installed on the host. This check runs at boot, on enable via `PATCH`, and on reload. Only the `major.minor.patch` part of the version is compared; a `0.1.0-snapshot-…` version counts as `0.1.0` and satisfies `^0.1.0`. A plugin that does not match is not started and a warning is logged (`engines.core ^0.2.0 is not satisfied by host core 0.1.0`). No persona user, schema or worker is created. The `plugin_installs` row and the `enabled` value are kept; the plugin shows as `running: false` in the list. If the host version is exactly `0.0.0` (an unversioned build running in the workspace), the check is skipped and a warning is given once.
- **CLI (`build`, `watch`, `pack`):** `engines.sdk` is checked, with the same rule, against the `@abinest/plugin-sdk-server` version resolved from the plugin root. If it does not match, the command fails and neither `dist/` nor the archive is written. If the SDK cannot be resolved or its version is `0.0.0`, a warning is given and the build continues. The CLI does not check `engines.core`.
- `*` matches every version; it deliberately leaves compatibility to the plugin author.

```json
{
  "id": "hello",
  "version": "0.0.1",
  "engines": { "core": "^0.1.0", "sdk": "^0.1.0" }
}
```

`abinest pack` first runs the same build as `abinest build`, then produces a release-ready archive. If the build fails, no archive is written.

```bash
abinest pack                  # <plugin>/out/hello-0.0.1.tgz
abinest pack --out ../dist    # writes the archive to another folder (creates it if missing)
```

The archive name comes from the `<id>-<version>` value in `plugin.json`. The contents are determined by the manifest, and the files sit at the root of the archive:

| Condition       | Files                                                              |
| --------------- | ------------------------------------------------------------------ |
| always          | `plugin.json`, `dist/index.js`, `dist/index.js.map`                |
| `ui: true`      | `dist/ui.js`, `dist/ui.css` (if present)                           |
| `storage: true` | `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/**` |

Source code, `node_modules`, `package.json`, hidden files and symlinks do not go into the archive. The same file content produces the same bytes on every operating system (file time, permissions and order have no effect).

A `<id>-<version>.tgz.sha256` file is written next to the archive and the command prints the digest to the screen. The file is in `sha256sum` format:

```bash
sha256sum -c hello-0.0.1.tgz.sha256   # hello-0.0.1.tgz: OK
```

Who applies the migrations is a matter for the API change that downloads and installs the archive; `pack` only carries the migration files.

---

## Contracts

`@abinest/contracts` is the single source: request and response Zod schemas, `ErrorCode`, cursor pagination (`limit` / `cursor` / `sort` / `filter` → `{ data, nextCursor, hasMore }`).

A new DTO is added to contracts first. The API and panel derive from there.

---

## Development

- Comments are in English. User-visible text goes through i18n.
- Cross-package dependencies use `workspace:*`.
- Tasks run through the root scripts: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Secrets are never committed.
- Cursor rules: `.cursor/rules/`.
