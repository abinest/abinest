import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { type PluginManifest } from "@abinest/contracts";
import {
  declaredEngineRange,
  lowerBoundNewerThan,
  PLUGIN_ENGINES_ABINEST_SINCE,
  PLUGIN_MIN_SUPPORTED_VERSION,
  startsBelowMinSupportedVersion,
} from "@abinest/contracts/plugin-engines";

import { PluginBuildError } from "./errors.js";
import { type BundlerLogger } from "./log.js";

const SDK_PACKAGE = "@abinest/plugin-sdk-server";

/** A range below the minimum supported version only warns: the host rejects it at launch. */
export function checkEngines(root: string, manifest: PluginManifest, log: BundlerLogger): void {
  const { field, range } = declaredEngineRange(manifest.engines);
  if (field === "core") {
    log.warn(
      "engines.core and engines.sdk are deprecated; replace them with engines.abinest. " +
        `Hosts older than ${PLUGIN_ENGINES_ABINEST_SINCE} cannot read engines.abinest`,
      { pluginId: manifest.id },
    );
  }
  if (startsBelowMinSupportedVersion(range)) {
    log.warn(
      `engines.${field} ${range} is below the minimum supported version ${PLUGIN_MIN_SUPPORTED_VERSION}; ` +
        "the host will not start this plugin",
      { pluginId: manifest.id },
    );
  }

  const version = resolveSdkVersion(root);
  if (version === null) {
    log.warn(
      `cannot resolve ${SDK_PACKAGE} from ${root}; engines.${field} not checked against it`,
      {
        pluginId: manifest.id,
      },
    );
    return;
  }

  const lowerBound = lowerBoundNewerThan(range, version);
  if (lowerBound !== null) {
    throw new PluginBuildError(
      `engines.${field} ${range} needs ${SDK_PACKAGE} ${lowerBound} or newer, resolved ${version}`,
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
