import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  installPluginSchema,
  pluginListItemSchema,
  pluginListSchema,
} from "../../src/plugins/plugin.schema";

const item = {
  pluginId: "hello-plugin",
  install: { enabled: true, running: false, version: "0.1.0" },
  registry: {
    repository: "abinest/hello-plugin",
    latestVersion: "0.1.0",
    releases: [
      {
        version: "0.1.0",
        prerelease: false,
        publishedAt: "2026-11-18T09:33:01Z",
        compatible: true,
      },
    ],
  },
};

describe("pluginListItemSchema", () => {
  it("accepts a full item", () => {
    assert.deepEqual(pluginListItemSchema.parse(item), item);
  });

  it("accepts null install and null registry", () => {
    const input = { pluginId: "hello-plugin", install: null, registry: null };
    assert.deepEqual(pluginListItemSchema.parse(input), input);
  });

  it("rejects extra keys", () => {
    assert.equal(pluginListItemSchema.safeParse({ ...item, enabled: true }).success, false);
    assert.equal(
      pluginListItemSchema.safeParse({ ...item, install: { ...item.install, extra: 1 } }).success,
      false,
    );
  });
});

describe("pluginListSchema", () => {
  it("accepts a list with registry availability", () => {
    const input = { registry: { available: false }, data: [item] };
    assert.deepEqual(pluginListSchema.parse(input), input);
  });

  it("rejects a list without registry availability", () => {
    assert.equal(pluginListSchema.safeParse({ data: [item] }).success, false);
  });
});

describe("installPluginSchema", () => {
  it("accepts an id with and without a version", () => {
    assert.deepEqual(installPluginSchema.parse({ pluginId: "hello-plugin" }), {
      pluginId: "hello-plugin",
    });
    assert.deepEqual(installPluginSchema.parse({ pluginId: "hello-plugin", version: "0.2.0" }), {
      pluginId: "hello-plugin",
      version: "0.2.0",
    });
  });

  it("rejects an invalid id", () => {
    assert.equal(installPluginSchema.safeParse({ pluginId: "Hello" }).success, false);
  });

  it("rejects a version that is not major.minor.patch", () => {
    assert.equal(
      installPluginSchema.safeParse({ pluginId: "hello-plugin", version: "1.0" }).success,
      false,
    );
  });

  it("rejects extra keys", () => {
    assert.equal(
      installPluginSchema.safeParse({ pluginId: "hello-plugin", extra: 1 }).success,
      false,
    );
  });
});
