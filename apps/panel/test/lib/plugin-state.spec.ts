import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type PluginListItem } from "@abinest/contracts";

import {
  type DerivedPluginState,
  compareVersions,
  derivePluginState,
  groupPluginItems,
} from "../../src/lib/plugin-state.ts";

const listing = {
  name: null,
  description: null,
  category: null,
  iconUrl: null,
  screenshotUrls: [],
  changelogUrl: null,
};

function item(overrides: Partial<PluginListItem> = {}): PluginListItem {
  return { pluginId: "hello", install: null, registry: null, listing, ...overrides };
}

function registry(latestVersion: string | null): NonNullable<PluginListItem["registry"]> {
  return { repository: "abinest/hello", latestVersion, releases: [] };
}

function installed(
  overrides: Partial<NonNullable<PluginListItem["install"]>> = {},
): NonNullable<PluginListItem["install"]> {
  return {
    enabled: true,
    running: true,
    version: "0.1.0",
    source: "REGISTRY",
    present: true,
    ...overrides,
  };
}

describe("compareVersions", () => {
  it("compares numerically", () => {
    assert.ok(compareVersions("0.10.0", "0.9.0") > 0);
    assert.ok(compareVersions("0.9.0", "0.10.0") < 0);
    assert.equal(compareVersions("1.2.3", "1.2.3"), 0);
  });
});

function derive(value: PluginListItem, registryAvailable: boolean): DerivedPluginState {
  const derived = derivePluginState(value, registryAvailable);
  assert.ok(derived);
  return derived;
}

describe("derivePluginState", () => {
  it("ignores an item with neither install nor registry", () => {
    assert.equal(derivePluginState(item(), true), null);
  });

  it("available: not installed with a compatible release", () => {
    const derived = derive(item({ registry: registry("0.1.0") }), true);
    assert.equal(derived.state, "available");
    assert.equal(derived.actions.install, true);
    assert.equal(derived.actions.uninstall, false);
  });

  it("incompatible: no release fits, no action", () => {
    const derived = derive(item({ registry: registry(null) }), true);
    assert.equal(derived.state, "incompatible");
    assert.equal(derived.notice, "incompatible");
    assert.deepEqual(derived.actions, {
      install: false,
      update: null,
      toggle: null,
      uninstall: false,
    });
  });

  it("local: only toggle, with a notice", () => {
    const derived = derive(
      item({ install: installed({ source: "LOCAL" }), registry: registry("0.9.0") }),
      true,
    );
    assert.equal(derived.state, "local");
    assert.equal(derived.notice, "local");
    assert.equal(derived.actions.toggle, "disable");
    assert.equal(derived.actions.update, null);
    assert.equal(derived.actions.uninstall, false);
  });

  it("local disabled offers enable", () => {
    const derived = derive(
      item({ install: installed({ source: "LOCAL", enabled: false, running: false }) }),
      true,
    );
    assert.equal(derived.actions.toggle, "enable");
  });

  it("missing: a local plugin whose folder is gone can only be uninstalled", () => {
    const derived = derive(
      item({
        install: installed({ source: "LOCAL", running: false, version: null, present: false }),
      }),
      true,
    );
    assert.equal(derived.state, "missing");
    assert.equal(derived.notice, "missing");
    assert.deepEqual(derived.actions, {
      install: false,
      update: null,
      toggle: null,
      uninstall: true,
    });
  });

  it("missing: offers install when the registry has a compatible release", () => {
    const derived = derive(
      item({
        install: installed({ source: "LOCAL", running: false, version: null, present: false }),
        registry: registry("0.1.0"),
      }),
      true,
    );
    assert.equal(derived.state, "missing");
    assert.deepEqual(derived.actions, {
      install: true,
      update: null,
      toggle: null,
      uninstall: true,
    });
  });

  it("missing: offers no install without a compatible release or a reachable registry", () => {
    const missing = installed({ running: false, version: null, present: false });
    assert.equal(
      derive(item({ install: missing, registry: registry(null) }), true).actions.install,
      false,
    );
    assert.equal(
      derive(item({ install: missing, registry: registry("0.1.0") }), false).actions.install,
      false,
    );
  });

  it("missing: a registry install whose folder is gone is not a failed start", () => {
    const derived = derive(
      item({ install: installed({ running: false, version: null, present: false }) }),
      true,
    );
    assert.equal(derived.state, "missing");
  });

  it("missing: a disabled plugin offers no enable", () => {
    const derived = derive(
      item({ install: installed({ enabled: false, running: false, present: false }) }),
      true,
    );
    assert.equal(derived.state, "missing");
    assert.equal(derived.actions.toggle, null);
  });

  it("failed start: enabled but not running", () => {
    const derived = derive(
      item({ install: installed({ running: false }), registry: registry("0.2.0") }),
      true,
    );
    assert.equal(derived.state, "failed");
    assert.equal(derived.actions.toggle, "disable");
    assert.deepEqual(derived.actions.update, { to: "0.2.0" });
    assert.equal(derived.actions.uninstall, true);
  });

  it("disabled: offers enable, update and uninstall", () => {
    const derived = derive(
      item({ install: installed({ enabled: false, running: false }), registry: registry("0.2.0") }),
      true,
    );
    assert.equal(derived.state, "disabled");
    assert.equal(derived.actions.toggle, "enable");
    assert.deepEqual(derived.actions.update, { to: "0.2.0" });
    assert.equal(derived.actions.uninstall, true);
  });

  it("running: offers disable and uninstall", () => {
    const derived = derive(item({ install: installed() }), true);
    assert.equal(derived.state, "running");
    assert.equal(derived.actions.toggle, "disable");
    assert.equal(derived.actions.uninstall, true);
  });

  it("update available when latest is greater", () => {
    const derived = derive(item({ install: installed(), registry: registry("0.2.0") }), true);
    assert.deepEqual(derived.actions.update, { to: "0.2.0" });
  });

  it("no update when versions are equal", () => {
    const derived = derive(item({ install: installed(), registry: registry("0.1.0") }), true);
    assert.equal(derived.actions.update, null);
  });

  it("no update when the installed version is newer", () => {
    const derived = derive(
      item({ install: installed({ version: "0.3.0" }), registry: registry("0.2.0") }),
      true,
    );
    assert.equal(derived.actions.update, null);
  });

  it("compares 0.9.0 and 0.10.0 numerically", () => {
    const derived = derive(
      item({ install: installed({ version: "0.9.0" }), registry: registry("0.10.0") }),
      true,
    );
    assert.deepEqual(derived.actions.update, { to: "0.10.0" });
  });

  it("no update when the installed version is unknown", () => {
    const derived = derive(
      item({ install: installed({ version: null }), registry: registry("0.2.0") }),
      true,
    );
    assert.equal(derived.actions.update, null);
  });

  it("registry unavailable removes install and update", () => {
    const available = derive(item({ registry: registry("0.1.0") }), false);
    assert.equal(available.actions.install, false);

    const running = derive(item({ install: installed(), registry: registry("0.2.0") }), false);
    assert.equal(running.actions.update, null);
    assert.equal(running.actions.toggle, "disable");
  });

  it("installed with registry null has no update", () => {
    const derived = derive(item({ install: installed(), registry: null }), true);
    assert.equal(derived.state, "running");
    assert.equal(derived.actions.update, null);
    assert.equal(derived.actions.uninstall, true);
  });
});

describe("groupPluginItems", () => {
  const reg = (latest: string | null) => ({
    repository: "a/b",
    latestVersion: latest,
    releases: [],
  });
  const inst = (running: boolean, version: string) => ({
    enabled: true,
    running,
    version,
    source: "REGISTRY" as const,
    present: true,
  });

  it("puts a missing plugin in attention", () => {
    const groups = groupPluginItems(
      [
        {
          pluginId: "gone",
          install: { ...inst(false, "1.0.0"), present: false },
          registry: null,
          listing,
        },
      ],
      true,
    );
    assert.deepEqual(
      groups.attention.map((i) => i.pluginId),
      ["gone"],
    );
  });

  it("splits attention, installed and available", () => {
    const groups = groupPluginItems(
      [
        { pluginId: "failed", install: inst(false, "1.0.0"), registry: reg("1.0.0"), listing },
        { pluginId: "outdated", install: inst(true, "1.0.0"), registry: reg("1.1.0"), listing },
        { pluginId: "fine", install: inst(true, "1.0.0"), registry: reg("1.0.0"), listing },
        { pluginId: "new", install: null, registry: reg("1.0.0"), listing },
      ],
      true,
    );
    assert.deepEqual(
      groups.attention.map((i) => i.pluginId),
      ["failed", "outdated"],
    );
    assert.deepEqual(
      groups.installed.map((i) => i.pluginId),
      ["fine"],
    );
    assert.deepEqual(
      groups.available.map((i) => i.pluginId),
      ["new"],
    );
  });
});
