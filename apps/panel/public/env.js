// Local/dev defaults. Overwritten at container boot by docker-entrypoint.sh.
// Same-origin `/api/v1` — Vite (dev) and nginx (Docker) proxy `/api` to the API.
window.__ENV__ = {
  API_BASE_URL: "/api/v1",
  APP_ENV: "development",
};
