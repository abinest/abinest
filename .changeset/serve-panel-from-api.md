---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

The API now serves the panel, so abinest runs as one image and one service. nginx and the separate panel image are gone.

- **Breaking:** one image, `ghcr.io/abinest/abinest`, replaces `ghcr.io/abinest/abinest/api` and `ghcr.io/abinest/abinest/panel`. `ABINEST_IMAGE` replaces `API_IMAGE` and `PANEL_IMAGE`.
- **Breaking:** the application is reached on port `3000` instead of `8080`. Compose publishes `3000:3000`, and the Swarm stack no longer publishes `8080`.
- **Breaking:** the Compose and Swarm files have no `panel` service. `PANEL_PORT`, `PANEL_API_BASE_URL`, `PANEL_API_PROXY_TARGET`, `API_BASE_URL`, `API_PROXY_TARGET` and `APP_ENV` are no longer used.
- **Breaking:** the panel cannot be hosted apart from the API. It always calls the address that served it, and the `env.js` runtime configuration is removed.
- With voice calls on, the API proxies LiveKit signaling under `/livekit/` to `LIVEKIT_URL`. It forwards only the signaling paths under `/livekit/rtc`, and passes no cookies in either direction. Call audio still goes straight to LiveKit.
- Updating or restarting the application can now interrupt calls in progress, because their signaling goes through the API.
- A panel tab left open across an upgrade now loads the new version when it can no longer load a part of the old one.
- The panel's files are served precompressed with Brotli and gzip.

To upgrade an existing installation:

1. Take the new Compose or Swarm file and its env example. Set `ABINEST_IMAGE`, and remove the variables listed above.
2. Point your reverse proxy or domain at port `3000` of the `api` service. It must forward WebSocket upgrades. Without a reverse proxy, users open port `3000`. Change `CORS_ORIGINS` if it names the old address.
3. Redeploy and remove the old `panel` service: `docker compose up -d --remove-orphans` with your usual `--env-file` and `-f` options, or `docker stack deploy --prune`.
