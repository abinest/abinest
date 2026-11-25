import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createApp, ref } from "vue";

import { PluginApiError } from "../src/plugin-api-error.js";
import { PLUGIN_CONTEXT_KEY } from "../src/plugin-context.js";
import { usePluginI18n } from "../src/plugin-i18n.js";

function withContext<T>(ctx: unknown, run: () => T): T {
  const app = createApp({ render: () => null });
  app.provide(PLUGIN_CONTEXT_KEY, ctx);
  return app.runWithContext(run);
}

describe("usePluginI18n", () => {
  it("returns the translator and locale of the injected plugin context", () => {
    const locale = ref("tr");
    const t = (key: string) => `tr:${key}`;
    const i18n = withContext({ pluginId: "poll", t, locale }, () => usePluginI18n());
    assert.equal(i18n.t("card.vote"), "tr:card.vote");
    locale.value = "en";
    assert.equal(i18n.locale.value, "en");
  });

  it("throws outside a plugin-mounted component", () => {
    assert.throws(() => usePluginI18n(), /usePluginContext/);
  });
});

describe("PluginApiError", () => {
  it("carries the plugin code of a rejected request", () => {
    const error = new PluginApiError("rejected", 409, "PLUGIN_REJECTED", "POLL_CLOSED");
    assert.equal(error.status, 409);
    assert.equal(error.code, "PLUGIN_REJECTED");
    assert.equal(error.pluginCode, "POLL_CLOSED");
  });

  it("leaves pluginCode undefined when absent", () => {
    assert.equal(new PluginApiError("x", 500, "INTERNAL_ERROR").pluginCode, undefined);
  });
});
