import { type PluginListItem } from "@abinest/contracts";

export type PluginState =
  "available" | "incompatible" | "missing" | "local" | "failed" | "disabled" | "running";

export type PluginAction = "install" | "update" | "toggle" | "uninstall";

export type PluginNotice = "incompatible" | "missing" | "local";

export interface PluginActions {
  install: boolean;
  update: { to: string } | null;
  toggle: "enable" | "disable" | null;
  uninstall: boolean;
}

export const PLUGIN_STATE_TAG_TYPES: Record<
  PluginState,
  "default" | "success" | "error" | "warning" | "info"
> = {
  available: "info",
  incompatible: "warning",
  missing: "warning",
  local: "default",
  failed: "error",
  disabled: "default",
  running: "success",
};

export const PLUGIN_STATE_KEYS: Record<PluginState, string> = {
  available: "plugins.stateAvailable",
  incompatible: "plugins.stateIncompatible",
  missing: "plugins.stateMissing",
  local: "plugins.stateLocal",
  failed: "plugins.stateFailed",
  disabled: "plugins.stateDisabled",
  running: "plugins.stateRunning",
};

export const PLUGIN_NOTICE_KEYS: Record<PluginNotice, string> = {
  incompatible: "plugins.noticeIncompatible",
  missing: "plugins.noticeMissing",
  local: "plugins.noticeLocal",
};

export interface DerivedPluginState {
  state: PluginState;
  actions: PluginActions;
  notice: PluginNotice | null;
}

/** Numeric `major.minor.patch` compare; a string compare would rank `0.9.0` above `0.10.0`. */
export function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

function updateTarget(item: PluginListItem, registryAvailable: boolean): { to: string } | null {
  const latest = item.registry?.latestVersion ?? null;
  const installed = item.install?.version ?? null;
  if (!registryAvailable || latest === null || installed === null) {
    return null;
  }
  return compareVersions(latest, installed) > 0 ? { to: latest } : null;
}

/** Returns null for an item with neither install nor registry data (cannot occur from the API). */
export function derivePluginState(
  item: PluginListItem,
  registryAvailable: boolean,
): DerivedPluginState | null {
  const { install, registry } = item;

  if (install === null) {
    if (registry === null) {
      return null;
    }
    if (registry.latestVersion === null) {
      return {
        state: "incompatible",
        actions: { install: false, update: null, toggle: null, uninstall: false },
        notice: "incompatible",
      };
    }
    return {
      state: "available",
      actions: { install: registryAvailable, update: null, toggle: null, uninstall: false },
      notice: null,
    };
  }

  if (!install.present) {
    return {
      state: "missing",
      actions: {
        install: registryAvailable && registry !== null && registry.latestVersion !== null,
        update: null,
        toggle: null,
        uninstall: true,
      },
      notice: "missing",
    };
  }

  const toggle = install.enabled ? "disable" : "enable";

  if (install.source === "LOCAL") {
    return {
      state: "local",
      actions: { install: false, update: null, toggle, uninstall: false },
      notice: "local",
    };
  }

  const state: PluginState = install.enabled
    ? install.running
      ? "running"
      : "failed"
    : "disabled";

  return {
    state,
    actions: {
      install: false,
      update: updateTarget(item, registryAvailable),
      toggle,
      uninstall: true,
    },
    notice: null,
  };
}

export type PluginGroup = "attention" | "installed" | "available";

export const PLUGIN_GROUP_ORDER: readonly PluginGroup[] = ["attention", "installed", "available"];

/** A failed start, a missing folder or a pending update needs the admin; the rest is calm. */
export function pluginGroupOf(item: PluginListItem, registryAvailable: boolean): PluginGroup {
  const derived = derivePluginState(item, registryAvailable);
  if (item.install === null) {
    return "available";
  }
  if (derived?.state === "failed" || derived?.state === "missing" || derived?.actions.update) {
    return "attention";
  }
  return "installed";
}

export function groupPluginItems(
  items: readonly PluginListItem[],
  registryAvailable: boolean,
): Record<PluginGroup, PluginListItem[]> {
  const groups: Record<PluginGroup, PluginListItem[]> = {
    attention: [],
    installed: [],
    available: [],
  };
  for (const item of items) {
    groups[pluginGroupOf(item, registryAvailable)].push(item);
  }
  return groups;
}
