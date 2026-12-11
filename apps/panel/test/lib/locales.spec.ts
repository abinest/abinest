import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PLUGIN_CATEGORIES, errorCodeSchema } from "@abinest/contracts";

import en from "../../src/locales/en.ts";
import tr from "../../src/locales/tr.ts";

function keyPaths(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, child]) =>
    keyPaths(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("locales", () => {
  it("English and Turkish have identical keys", () => {
    assert.deepEqual(keyPaths(tr).sort(), keyPaths(en).sort());
  });

  it("every plugin category has a label in both locales", () => {
    for (const category of PLUGIN_CATEGORIES) {
      assert.ok(category in en.plugins.categoryNames, `en.plugins.categoryNames.${category}`);
      assert.ok(category in tr.plugins.categoryNames, `tr.plugins.categoryNames.${category}`);
    }
  });

  it("every PLUGIN_* error code has a message in both locales", () => {
    const pluginCodes = errorCodeSchema.options.filter((code) => code.startsWith("PLUGIN_"));
    assert.ok(pluginCodes.length > 0);
    for (const code of pluginCodes) {
      assert.ok(code in en.errors, `en.errors.${code}`);
      assert.ok(code in tr.errors, `tr.errors.${code}`);
    }
  });

  it("every CALL* error code has a message in both locales", () => {
    const callCodes = errorCodeSchema.options.filter((code) => code.startsWith("CALL"));
    assert.ok(callCodes.length > 0);
    for (const code of callCodes) {
      assert.ok(code in en.errors, `en.errors.${code}`);
      assert.ok(code in tr.errors, `tr.errors.${code}`);
    }
  });
});
