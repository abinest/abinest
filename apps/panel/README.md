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

The panel needs the API in development too (`pnpm dev` runs both).

## Configuration

The panel has no settings of its own. It calls `/api/v1`, `/socket.io` and `/livekit` on the origin that served it. In development Vite forwards those paths to the API on port 3000.

## Design

The product and visual design decisions are in [`PRODUCT.md`](./PRODUCT.md) and [`DESIGN.md`](./DESIGN.md).


## License

[Apache-2.0](../../LICENSE)
