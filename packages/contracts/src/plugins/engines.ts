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
export const PLUGIN_ENGINES_FLOOR = "0.2.0";

export type EngineRangeRejection =
  | { reason: "below-floor"; floor: string }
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

/** The upper bound is ignored: a plugin keeps running until the floor passes its lower bound. */
export function checkEngineRange(range: string, version: string): EngineRangeRejection | null {
  const lowerBound = engineLowerBound(range);
  if (lowerBound === null || lt(lowerBound, PLUGIN_ENGINES_FLOOR)) {
    return { reason: "below-floor", floor: PLUGIN_ENGINES_FLOOR };
  }
  if (gt(lowerBound, releaseVersion(version))) {
    return { reason: "newer-than-host", lowerBound, version };
  }
  return null;
}

/** True when no alternative of the range is open-ended; `^0.2.0` counts, as it ends below `0.3.0`. */
export function engineRangeHasUpperBound(range: string): boolean {
  return new Range(range).set.every((comparators) =>
    comparators.some(({ operator }) => operator === "<" || operator === "<="),
  );
}
