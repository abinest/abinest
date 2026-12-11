// Published as `@abinest/contracts/plugin-engines` and kept out of the root index:
// `satisfies` pulls in semver's Range classes, which the panel bundle must not carry.
import gte from "semver/functions/gte";
import parse from "semver/functions/parse";
import satisfies from "semver/functions/satisfies";
import minVersion from "semver/ranges/min-version";

import { type PluginEngines } from "./manifest.schema";

export type PluginEngineField = keyof PluginEngines;

export interface PluginEngineMismatch {
  field: PluginEngineField;
  range: string;
  version: string;
}

export type PluginEngineVersions = Partial<Record<PluginEngineField, string>>;

/**
 * `major.minor.patch` without prerelease or build tags. A snapshot such as `0.1.0-snapshot-x`
 * ranks below `0.1.0` in semver, so comparing it raw would reject plugins targeting the release it
 * will become.
 */
export function releaseVersion(version: string): string {
  const parsed = parse(version);
  if (!parsed) {
    throw new Error(`Invalid semver version: ${version}`);
  }
  return `${parsed.major}.${parsed.minor}.${parsed.patch}`;
}

/** Workspace builds are never bumped; only the exact `0.0.0` counts, not a `0.0.0-*` prerelease. */
export function isUnversioned(version: string): boolean {
  return version === "0.0.0";
}

/** The manifest is strict, so every older host rejects one that carries listing fields. */
export const PLUGIN_LISTING_MIN_CORE = "0.2.0";

/** Compares by release part, like the launch check. */
export function allowsCoreBelow(range: string, version: string): boolean {
  const lowest = minVersion(range);
  return lowest !== null && !gte(releaseVersion(lowest.version), version);
}

/** Checks only the fields a version is given for; each one is compared by its release part. */
export function checkPluginEngines(
  engines: PluginEngines,
  versions: PluginEngineVersions,
): PluginEngineMismatch[] {
  const mismatches: PluginEngineMismatch[] = [];
  for (const field of ["core", "sdk"] as const) {
    const version = versions[field];
    if (version === undefined) {
      continue;
    }
    const range = engines[field];
    if (!satisfies(releaseVersion(version), range)) {
      mismatches.push({ field, range, version });
    }
  }
  return mismatches;
}
