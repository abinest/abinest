# @abinest/panel

The abinest web app: a Vue 3 single-page app built with Vite and Naive UI.

- Sign-in, the app shell (sidebar and top bar), light and dark themes.
- Pinia for session and theme state, TanStack Query for server state.
- Live updates over Socket.IO, and English and Turkish locales.
- Panel slots that render components contributed by plugins.

## Develop

From the repository root:

```bash
pnpm panel:dev                        # http://localhost:5173
pnpm --filter @abinest/panel test
pnpm --filter @abinest/panel typecheck
pnpm panel:build                      # outputs apps/panel/dist
```

In development Vite proxies `/api` to the API on port 3000, so start the API too (`pnpm dev` runs both).

## Configuration

Copy [`.env.example`](./.env.example) to `.env`. `VITE_API_BASE_URL` is the base URL for API calls and defaults to the same-origin `/api/v1`.

In the built app the same settings come from `/env.js`, which sets `window.__ENV__` when the container starts. Nothing in it is secret. See `src/config/runtime-env.ts`.

## Design

The product and visual design decisions are in [`PRODUCT.md`](./PRODUCT.md) and [`DESIGN.md`](./DESIGN.md).

## Docker

The image is built from [`infra/docker/panel/Dockerfile`](../../infra/docker/panel/Dockerfile). nginx serves the app and proxies `/api` and `/socket.io` to the API.

## License

[Apache-2.0](../../LICENSE)
