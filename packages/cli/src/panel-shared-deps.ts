import { createRequire } from "node:module";
import { join } from "node:path";

import { PluginBuildError } from "./errors.js";

import type { Plugin } from "vite";

const SHARED = {
  vue: { virtualId: "\0abinest-shared:vue", global: "vue" },
  "naive-ui": { virtualId: "\0abinest-shared:naive-ui", global: "naiveUi" },
} as const;

type SharedPackage = keyof typeof SHARED;

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const SKIPPED_EXPORTS = new Set(["default", "__esModule"]);

/** Re-exports every name from the host's namespace, which the panel publishes on `globalThis.__ABINEST__`. */
export function sharedModuleCode(globalKey: string, names: readonly string[]): string {
  const exports = names
    .filter((name) => IDENTIFIER.test(name) && !SKIPPED_EXPORTS.has(name))
    .sort()
    .map((name) => `export const ${name} = m.${name};`);
  return [`const m = globalThis.__ABINEST__.${globalKey};`, ...exports, ""].join("\n");
}

/** Export names come from the plugin's own installed package, so imports compile against its version. */
export function enumerateExports(root: string, pkg: SharedPackage): string[] {
  const require = createRequire(join(root, "package.json"));
  try {
    return Object.keys(require(pkg) as Record<string, unknown>);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new PluginBuildError(
      `cannot enumerate exports of "${pkg}" from ${root} (is it installed?): ${reason}`,
    );
  }
}

export function sharedDepsPlugin(root: string): Plugin {
  const cache = new Map<SharedPackage, string>();
  return {
    name: "abinest-shared-deps",
    enforce: "pre",
    resolveId(id) {
      if (id in SHARED) {
        return SHARED[id as SharedPackage].virtualId;
      }
      if (id.startsWith("vue/") || id.startsWith("@vue/")) {
        throw new PluginBuildError(
          `"${id}" cannot be imported in a panel entry: it would load a second Vue runtime. Import from "vue" instead.`,
        );
      }
      return null;
    },
    load(id) {
      const pkg = (Object.keys(SHARED) as SharedPackage[]).find(
        (key) => SHARED[key].virtualId === id,
      );
      if (!pkg) {
        return null;
      }
      let code = cache.get(pkg);
      if (code === undefined) {
        code = sharedModuleCode(SHARED[pkg].global, enumerateExports(root, pkg));
        cache.set(pkg, code);
      }
      return code;
    },
  };
}
