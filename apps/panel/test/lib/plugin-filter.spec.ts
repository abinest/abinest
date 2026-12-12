import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type PluginListItem } from "@abinest/contracts";

import { canConfirmUninstall, filterPluginItems } from "../../src/lib/plugin-filter.ts";

const registry = { repository: "abinest/x", latestVersion: "0.1.0", releases: [] };
const listing = {
  name: null,
  description: null,
  category: null,
  iconUrl: null,
  screenshotUrls: [],
  changelogUrl: null,
};
const items: PluginListItem[] = [
  {
    pluginId: "hello",
    install: { enabled: true, running: true, version: "0.1.0", source: "REGISTRY", present: true },
    registry,
    listing,
  },
  { pluginId: "hello-plugin", install: null, registry, listing },
  { pluginId: "Other", install: null, registry, listing },
  {
    pluginId: "local",
    install: { enabled: true, running: true, version: null, source: "LOCAL", present: true },
    registry: null,
    listing,
  },
];

function ids(filter: Parameters<typeof filterPluginItems>[1], search: string): string[] {
  return filterPluginItems(items, filter, search).map((item) => item.pluginId);
}

describe("filterPluginItems", () => {
  it("all keeps everything", () => {
    assert.equal(ids("all", "").length, 4);
  });

  it("installed keeps entries with an install", () => {
    assert.deepEqual(ids("installed", ""), ["hello", "local"]);
  });

  it("available keeps not-installed registry entries", () => {
    assert.deepEqual(ids("available", ""), ["hello-plugin", "Other"]);
  });

  it("search combines with the filter, ignoring case", () => {
    assert.deepEqual(ids("available", "HEL"), ["hello-plugin"]);
    assert.deepEqual(ids("all", "hel"), ["hello", "hello-plugin"]);
    assert.deepEqual(ids("installed", "other"), []);
  });
});

describe("canConfirmUninstall", () => {
  it("allows keeping the database without typing", () => {
    assert.equal(canConfirmUninstall("hello", false, ""), true);
  });

  it("requires the exact id to delete the database", () => {
    assert.equal(canConfirmUninstall("hello", true, ""), false);
    assert.equal(canConfirmUninstall("hello", true, "hell"), false);
    assert.equal(canConfirmUninstall("hello", true, "Hello"), false);
    assert.equal(canConfirmUninstall("hello", true, "hello"), true);
  });
});
