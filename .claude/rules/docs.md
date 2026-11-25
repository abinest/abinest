# Documentation

User-facing documentation lives in the separate repository `abinest/docs` (VitePress), not in this repo's READMEs.
READMEs stay short: what the package is, how to install or run it, and a link to the docs.

## When to update the docs
A change affects the docs when it alters behaviour that a self-hoster or a plugin developer relies on:
- environment variables (`apps/api/src/config/env.schema.ts`), Docker images, Compose or Swarm files in `infra/docker/`
- first-admin bootstrap, upgrade or migration behaviour
- `plugin.json` manifest fields, `@abinest/plugin-sdk-*` APIs, `abinest` CLI commands, plugin admin API
- anything the docs pages describe as a user-visible concept (hierarchy, roles, rooms, notifications)

## What to do
- Update the matching page in `abinest/docs`, or, when the docs repo is not available in the session, list the
  pages that need changes in the PR description or open an issue in `abinest/docs`.
- `infra/docker/compose` and `infra/docker/swarm` files are copied into `abinest/docs/public/self-hosting/`.
  Copy them again when they change.
- Keep README content in sync only for install/run commands; do not move reference material back into READMEs.
