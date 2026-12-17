// Published as `@abinest/contracts/plugin-engines` and kept out of the root index: range parsing
// pulls in semver's Range classes, which the panel bundle must not carry.
import Range from "semver/classes/range";
import gt from "semver/functions/gt";
import lt from "semver/functions/lt";
import parse from "semver/functions/parse";
import minVersion from "semver/ranges/min-version";

import { type PluginEngines } from "./manifest.schema";

export type PluginEngineField = keyof PluginEngines;

/** Raised only in a release that removes plugin API, to the version that introduced its replacement. */
export const PLUGIN_MIN_SUPPORTED_VERSION = "0.2.0";

/**
 * Does not move with later releases: hosts older than this reject a manifest with `engines.abinest`.
 *
 * @deprecated 0.3.0 Remove with `engines.core` and `engines.sdk`, when the minimum supported version reaches this one.
 */
export const PLUGIN_ENGINES_ABINEST_SINCE = "0.3.0";

export interface DeclaredEngineRange {
  field: "abinest" | "core";
  range: string;
}

export function declaredEngineRange({ abinest, core }: PluginEngines): DeclaredEngineRange {
  if (abinest !== undefined) {
    return { field: "abinest", range: abinest };
  }
  if (core !== undefined) {
    return { field: "core", range: core };
  }
  throw new Error("engines declares neither abinest nor core");
}

export type EngineRangeRejection =
  | { reason: "below-min-supported"; minVersion: string }
  | { reason: "newer-than-host"; lowerBound: string; version: string };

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

/** Null when the range matches no version. */
export function engineLowerBound(range: string): string | null {
  const lowest = minVersion(range);
  return lowest === null ? null : releaseVersion(lowest.version);
}

/** A range that matches no version counts as below the minimum supported version. */
export function startsBelowMinSupportedVersion(range: string): boolean {
  const lowerBound = engineLowerBound(range);
  return lowerBound === null || lt(lowerBound, PLUGIN_MIN_SUPPORTED_VERSION);
}

/** @deprecated 0.3.0 Remove with `PLUGIN_ENGINES_ABINEST_SINCE`. */
export function startsBelowAbinestKeyVersion(range: string): boolean {
  const lowerBound = engineLowerBound(range);
  return lowerBound === null || lt(lowerBound, PLUGIN_ENGINES_ABINEST_SINCE);
}

/** The lower bound when it is newer than the release part of `version`, otherwise null. */
export function lowerBoundNewerThan(range: string, version: string): string | null {
  const lowerBound = engineLowerBound(range);
  return lowerBound !== null && gt(lowerBound, releaseVersion(version)) ? lowerBound : null;
}

/** Ignores the upper bound, so a plugin keeps running on hosts newer than its range. */
export function checkEngineRange(range: string, version: string): EngineRangeRejection | null {
  if (startsBelowMinSupportedVersion(range)) {
    return { reason: "below-min-supported", minVersion: PLUGIN_MIN_SUPPORTED_VERSION };
  }
  const lowerBound = lowerBoundNewerThan(range, version);
  return lowerBound === null ? null : { reason: "newer-than-host", lowerBound, version };
}

/** True when no alternative of the range is open-ended; `^0.2.0` counts, as it ends below `0.3.0`. */
export function engineRangeHasUpperBound(range: string): boolean {
  return new Range(range).set.every((comparators) =>
    comparators.some(({ operator }) => operator === "<" || operator === "<="),
  );
}
