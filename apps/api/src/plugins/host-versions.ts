import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { type PluginHostVersions } from "./plugins.types";

export const PLUGIN_HOST_VERSIONS = Symbol("PLUGIN_HOST_VERSIONS");

const API_PACKAGE = "@abinest/api";

/** Throws when the version cannot be found: that is a broken deployment, not a plugin problem. */
export function readHostVersions(): PluginHostVersions {
  return { abinest: findPackageVersion(__dirname, API_PACKAGE) };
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
