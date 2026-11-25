// Vitest runs in `test` mode, which the runtime env schema does not accept; inject what `/env.js` would.
(window as unknown as { __ENV__: Record<string, string> }).__ENV__ = {
  API_BASE_URL: "/api/v1",
  APP_ENV: "development",
};
