import { access, rm } from "node:fs/promises";
import { join } from "node:path";

import { PluginBuildError } from "./errors.js";
import { sharedDepsPlugin } from "./panel-shared-deps.js";

import type { BundlerLogger } from "./log.js";
import type { InlineConfig } from "vite";

export const PANEL_ENTRY_SRC = "src/ui.ts";
export const PANEL_ENTRY_OUT = "dist/ui.js";
export const PANEL_STYLE_OUT = "dist/ui.css";

/**
 * Fixed rules, never read from the plugin: `configFile: false` keeps a plugin from swapping
 * plugins, externals or the output layout.
 */
async function panelViteConfig(root: string): Promise<InlineConfig> {
  // Dynamic imports: both packages are ESM-only and only ui plugins need them.
  const { default: vue } = await import("@vitejs/plugin-vue");
  return {
    root,
    configFile: false,
    envDir: false,
    publicDir: false,
    logLevel: "silent",
    mode: "production",
    plugins: [sharedDepsPlugin(root), vue()],
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      __VUE_OPTIONS_API__: "true",
      __VUE_PROD_DEVTOOLS__: "false",
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false",
    },
    build: {
      outDir: "dist",
      // dist/ also holds the server bundle
      emptyOutDir: false,
      target: "es2022",
      // The shim reads each name off the host namespace; drop the reads nothing uses.
      rolldownOptions: { treeshake: { propertyReadSideEffects: false } },
      lib: {
        entry: join(root, PANEL_ENTRY_SRC),
        formats: ["es"],
        fileName: () => "ui.js",
        cssFileName: "ui",
      },
    },
  };
}

async function preparePanelEntry(root: string): Promise<void> {
  try {
    await access(join(root, PANEL_ENTRY_SRC));
  } catch {
    throw new PluginBuildError(`manifest sets ui but ${PANEL_ENTRY_SRC} is missing`);
  }
  await rm(join(root, PANEL_STYLE_OUT), { force: true });
}

export async function buildPanelEntry(root: string): Promise<void> {
  await preparePanelEntry(root);
  const { build } = await import("vite");
  await build(await panelViteConfig(root));
}

export interface PanelWatcher {
  close(): Promise<void>;
}

interface WatcherEvent {
  code: string;
  error?: { message?: string };
  result?: { close?: () => Promise<void> };
}

interface WatcherLike {
  on(event: "event", listener: (event: WatcherEvent) => void): unknown;
  close(): Promise<void>;
}

export async function watchPanelEntry(
  root: string,
  pluginId: string,
  log: BundlerLogger,
): Promise<PanelWatcher> {
  await preparePanelEntry(root);
  const config = await panelViteConfig(root);
  const { build } = await import("vite");
  const result = (await build({
    ...config,
    build: { ...config.build, watch: {} },
  })) as unknown as WatcherLike;

  let builds = 0;
  result.on("event", (event) => {
    if (event.code === "ERROR") {
      log.error("rebuild failed", { pluginId, errors: [event.error?.message ?? "unknown error"] });
      return;
    }
    if (event.code !== "BUNDLE_END") {
      return;
    }
    void event.result?.close?.();
    builds += 1;
    log.info(builds === 1 ? "built dist/ui.js" : "rebuilt dist/ui.js", {
      pluginId,
      out: PANEL_ENTRY_OUT,
    });
  });
  return { close: () => result.close() };
}
