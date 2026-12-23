import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { ApiBaselineError } from "./errors.js";

const PackageManifestSchema = z.object({
  name: z.string(),
  type: z.enum(["commonjs", "module"]).default("commonjs"),
  types: z.string().optional(),
  exports: z.unknown().optional(),
  dependencies: z.record(z.string(), z.string()).default({}),
  peerDependencies: z.record(z.string(), z.string()).default({}),
});

type PackageManifest = z.infer<typeof PackageManifestSchema>;

export interface WorkspaceDependency {
  name: string;
  typesEntry: string;
  /** Declaration files of the typed subpath exports, by specifier. */
  subpaths: ReadonlyMap<string, string>;
}

export interface PackageInfo {
  name: string;
  typesEntry: string;
  dependencies: readonly WorkspaceDependency[];
  peerDependencies: Readonly<Record<string, string>>;
}

export function readPackageInfo(dir: string): PackageInfo {
  const manifest = readManifest(dir);
  const [subpath] = typedSubpaths(manifest).keys();
  if (subpath !== undefined) {
    throw new ApiBaselineError(
      `${manifest.name} exports types from "${subpath}"; only a single typed entry is supported`,
    );
  }

  const dependencies = new Map<string, WorkspaceDependency>();
  collectWorkspaceDependencies(dir, manifest, dependencies);
  return {
    name: manifest.name,
    typesEntry: typesEntry(dir, manifest),
    dependencies: [...dependencies.values()],
    peerDependencies: manifest.peerDependencies,
  };
}

function collectWorkspaceDependencies(
  dir: string,
  manifest: PackageManifest,
  found: Map<string, WorkspaceDependency>,
): void {
  for (const [name, range] of Object.entries(manifest.dependencies)) {
    if (!range.startsWith("workspace:") || found.has(name)) {
      continue;
    }
    const link = join(dir, "node_modules", name);
    if (!existsSync(link)) {
      throw new ApiBaselineError(`${name} is not installed in ${dir}`);
    }
    const dependencyDir = realpathSync(link);
    const dependency = readManifest(dependencyDir);
    if (dependency.type !== manifest.type) {
      throw new ApiBaselineError(
        `${name} is "${dependency.type}" but ${manifest.name} is "${manifest.type}"; ` +
          "the copied declarations would change module format",
      );
    }
    const subpaths = [...typedSubpaths(dependency)].map(
      ([subpath, file]) => [name + subpath.slice(1), join(dependencyDir, file)] as const,
    );
    found.set(name, {
      name,
      typesEntry: typesEntry(dependencyDir, dependency),
      subpaths: new Map(subpaths),
    });
    collectWorkspaceDependencies(dependencyDir, dependency, found);
  }
}

export function readManifest(dir: string): PackageManifest {
  const file = join(dir, "package.json");
  if (!existsSync(file)) {
    throw new ApiBaselineError(`${file} does not exist`);
  }
  const parsed = PackageManifestSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    throw new ApiBaselineError(`${file} is invalid:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

function typesEntry(dir: string, manifest: PackageManifest): string {
  if (manifest.types === undefined) {
    throw new ApiBaselineError(`${manifest.name} has no "types" entry in package.json`);
  }
  const entry = join(dir, manifest.types);
  if (!existsSync(entry)) {
    throw new ApiBaselineError(`${entry} does not exist; build ${manifest.name} first`);
  }
  return entry;
}

function typedSubpaths({ exports }: PackageManifest): Map<string, string> {
  const subpaths = new Map<string, string>();
  if (typeof exports !== "object" || exports === null) {
    return subpaths;
  }
  for (const [subpath, target] of Object.entries(exports)) {
    const types = subpath.startsWith("./") ? typesCondition(target) : undefined;
    if (types !== undefined) {
      subpaths.set(subpath, types);
    }
  }
  return subpaths;
}

function typesCondition(target: unknown): string | undefined {
  if (typeof target !== "object" || target === null) {
    return undefined;
  }
  for (const [condition, value] of Object.entries(target)) {
    const types =
      condition === "types" && typeof value === "string" ? value : typesCondition(value);
    if (types !== undefined) {
      return types;
    }
  }
  return undefined;
}
