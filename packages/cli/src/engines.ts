import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { type PluginManifest } from "@abinest/contracts";
import { checkPluginEngines, isUnversioned } from "@abinest/contracts/plugin-engines";

import { PluginBuildError } from "./errors.js";
import { type BundlerLogger } from "./log.js";

const SDK_PACKAGE = "@abinest/plugin-sdk-server";

/**
 * Checks `engines.sdk` against the SDK the bundle will embed. An SDK that cannot be resolved or is
 * an unversioned workspace link (`0.0.0`) only warns: the host still enforces the range at launch.
 */
export function checkSdkEngine(root: string, manifest: PluginManifest, log: BundlerLogger): void {
  const version = resolveSdkVersion(root);
  if (version === null) {
    log.warn(`cannot resolve ${SDK_PACKAGE} from ${root}; engines.sdk not checked`, {
      pluginId: manifest.id,
    });
    return;
  }
  if (isUnversioned(version)) {
    log.warn(`${SDK_PACKAGE} is unversioned (${version}); engines.sdk not checked`, {
      pluginId: manifest.id,
    });
    return;
  }

  const [mismatch] = checkPluginEngines(manifest.engines, { sdk: version });
  if (mismatch) {
    throw new PluginBuildError(
      `engines.sdk ${mismatch.range} is not satisfied by ${SDK_PACKAGE} ${mismatch.version}`,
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
