import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export interface PluginHostVersions {
  core: string;
  sdk: string;
}

export const PLUGIN_HOST_VERSIONS = Symbol("PLUGIN_HOST_VERSIONS");

const CORE_PACKAGE = "@abinest/api";
const SDK_PACKAGE = "@abinest/plugin-sdk-server";

/**
 * Throws when a version cannot be found: the API ships both packages, so a miss is a broken
 * deployment rather than a plugin problem.
 */
export function readHostVersions(): PluginHostVersions {
  return {
    core: findPackageVersion(__dirname, CORE_PACKAGE),
    // The SDK only exports ".", so its package.json is found from the resolved entry, not by subpath.
    sdk: findPackageVersion(dirname(require.resolve(SDK_PACKAGE)), SDK_PACKAGE),
  };
}

export function findPackageVersion(fromDir: string, name: string): string {
  return findPackage(fromDir, name).version;
}

export function findPackageRoot(fromDir: string, name: string): string {
  return findPackage(fromDir, name).root;
}

/**
 * Walks up by package name rather than a fixed relative path, so the lookup works from `src/`
 * (jest, ts-node), `dist/src/` (workspace build) and `/app/dist/src/` (image).
 */
function findPackage(fromDir: string, name: string): { root: string; version: string } {
  let dir = fromDir;
  for (;;) {
    const file = join(dir, "package.json");
    if (existsSync(file)) {
      const pkg = JSON.parse(readFileSync(file, "utf8")) as { name?: unknown; version?: unknown };
      if (pkg.name === name && typeof pkg.version === "string") {
        return { root: dir, version: pkg.version };
      }
    }
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error(`package.json for ${name} not found above ${fromDir}`);
    }
    dir = parent;
  }
}
