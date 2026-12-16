import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { type PluginManifest } from "@abinest/contracts";
import {
  engineLowerBound,
  PLUGIN_ENGINES_FLOOR,
  releaseVersion,
} from "@abinest/contracts/plugin-engines";
import lt from "semver/functions/lt";

import { PluginBuildError } from "./errors.js";
import { type BundlerLogger } from "./log.js";

const SDK_PACKAGE = "@abinest/plugin-sdk-server";

/**
 * A lower bound below the floor only warns: the host refuses the plugin, but a build of it is
 * still useful while the manifest is being fixed. An unresolvable SDK only warns too, because the
 * host checks `engines.sdk` again at launch.
 */
export function checkEngines(root: string, manifest: PluginManifest, log: BundlerLogger): void {
  for (const field of ["core", "sdk"] as const) {
    const range = manifest.engines[field];
    const lowerBound = engineLowerBound(range);
    if (lowerBound === null || lt(lowerBound, PLUGIN_ENGINES_FLOOR)) {
      log.warn(
        `engines.${field} ${range} starts below the engines floor ${PLUGIN_ENGINES_FLOOR}; ` +
          "the host will not start this plugin",
        { pluginId: manifest.id },
      );
    }
  }

  const version = resolveSdkVersion(root);
  if (version === null) {
    log.warn(`cannot resolve ${SDK_PACKAGE} from ${root}; engines.sdk not checked`, {
      pluginId: manifest.id,
    });
    return;
  }

  const lowerBound = engineLowerBound(manifest.engines.sdk);
  if (lowerBound !== null && lt(releaseVersion(version), lowerBound)) {
    throw new PluginBuildError(
      `engines.sdk ${manifest.engines.sdk} needs ${SDK_PACKAGE} ${lowerBound} or newer, ` +
        `resolved ${version}`,
    );
  }
}

function resolveSdkVersion(root: string): string | null {
  let entry: string;
  try {
    entry = createRequire(join(root, "package.json")).resolve(SDK_PACKAGE);
  } catch {
    return null;
  }

  // The SDK only exports ".", so `<sdk>/package.json` is not resolvable; walk up from the entry.
  let dir = dirname(entry);
  for (;;) {
    const file = join(dir, "package.json");
    if (existsSync(file)) {
      const pkg = JSON.parse(readFileSync(file, "utf8")) as { name?: unknown; version?: unknown };
      if (pkg.name === SDK_PACKAGE && typeof pkg.version === "string") {
        return pkg.version;
      }
    }
    const parent = dirname(dir);
    if (parent === dir || dir === root) {
      return null;
    }
    dir = parent;
  }
}
