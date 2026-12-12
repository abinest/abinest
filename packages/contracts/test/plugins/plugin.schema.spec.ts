import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  installPluginSchema,
  pluginListItemSchema,
  pluginListSchema,
  pluginRoomTypeListSchema,
  readPluginListing,
  uninstallPluginQuerySchema,
} from "../../src/plugins/plugin.schema";

const item = {
  pluginId: "hello-plugin",
  install: { enabled: true, running: false, version: "0.1.0", source: "REGISTRY", present: true },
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
  listing: {
    name: "Hello",
    description: null,
    category: "developer-tools",
    iconUrl: "/api/v1/plugins/hello-plugin/listing/icon?v=0.1.0",
    screenshotUrls: [
      "/api/v1/plugins/hello-plugin/listing/screenshots/0?v=0.1.0",
      "/api/v1/plugins/hello-plugin/listing/screenshots/1?v=0.1.0",
    ],
    changelogUrl: null,
  },
};

describe("pluginListItemSchema", () => {
  it("accepts a full item", () => {
    assert.deepEqual(pluginListItemSchema.parse(item), item);
  });

  it("accepts null install and null registry", () => {
    const input = {
      pluginId: "hello-plugin",
      install: null,
      registry: null,
      listing: {
        name: null,
        description: null,
        category: null,
        iconUrl: null,
        screenshotUrls: [],
        changelogUrl: null,
      },
    };
    assert.deepEqual(pluginListItemSchema.parse(input), input);
  });

  it("requires every file URL field in listing", () => {
    for (const key of ["iconUrl", "screenshotUrls", "changelogUrl"] as const) {
      const { [key]: _removed, ...listing } = item.listing;
      assert.equal(pluginListItemSchema.safeParse({ ...item, listing }).success, false, key);
    }
  });

  it("requires listing", () => {
    const { listing: _listing, ...withoutListing } = item;
    assert.equal(pluginListItemSchema.safeParse(withoutListing).success, false);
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

describe("pluginInstallStateSchema source", () => {
  it("rejects an unknown source", () => {
    const bad = { ...item, install: { ...item.install, source: "REMOTE" } };
    assert.equal(pluginListItemSchema.safeParse(bad).success, false);
  });

  it("requires a source", () => {
    const { source: _source, ...install } = item.install;
    assert.equal(pluginListItemSchema.safeParse({ ...item, install }).success, false);
  });

  it("requires present", () => {
    const { present: _present, ...install } = item.install;
    assert.equal(pluginListItemSchema.safeParse({ ...item, install }).success, false);
  });
});

describe("uninstallPluginQuerySchema", () => {
  it("defaults purgeData to false", () => {
    assert.deepEqual(uninstallPluginQuerySchema.parse({}), { purgeData: false });
  });

  it("parses true and false", () => {
    assert.deepEqual(uninstallPluginQuerySchema.parse({ purgeData: "true" }), { purgeData: true });
    assert.deepEqual(uninstallPluginQuerySchema.parse({ purgeData: "false" }), {
      purgeData: false,
    });
  });

  it("rejects other values and unknown keys", () => {
    assert.equal(uninstallPluginQuerySchema.safeParse({ purgeData: "maybe" }).success, false);
    assert.equal(uninstallPluginQuerySchema.safeParse({ purgeData: "1" }).success, false);
    assert.equal(uninstallPluginQuerySchema.safeParse({ extra: "x" }).success, false);
  });
});

describe("readPluginListing", () => {
  const empty = { name: null, description: null, category: null };
  const listing = { name: "Polls", description: "Vote in rooms", category: "communication" };

  it("reads the fields of a manifest with fields this host does not know", () => {
    assert.deepEqual(readPluginListing({ ...listing, id: "poll-plugin", future: true }), listing);
  });

  it("drops only the invalid field", () => {
    assert.deepEqual(readPluginListing({ ...listing, description: 5 }), {
      ...listing,
      description: null,
    });
  });

  it("returns nulls for a manifest that is missing or not an object", () => {
    for (const manifest of [undefined, null, "manifest", [], {}]) {
      assert.deepEqual(readPluginListing(manifest), empty);
    }
  });
});

describe("pluginRoomTypeListSchema", () => {
  it("accepts a list of room types", () => {
    const input = {
      data: [
        { pluginId: "board-plugin", type: "board" },
        { pluginId: "kanban-plugin", type: "board" },
      ],
    };
    assert.deepEqual(pluginRoomTypeListSchema.parse(input), input);
  });

  it("rejects a type outside the grammar", () => {
    const input = { data: [{ pluginId: "board-plugin", type: "Board" }] };
    assert.equal(pluginRoomTypeListSchema.safeParse(input).success, false);
  });
});
