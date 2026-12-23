import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import gte from "semver/functions/gte";

import { readAccepted } from "./accepted.js";
import { compareDeclarations } from "./compare.js";
import { ApiBaselineError } from "./errors.js";
import { readPackageInfo } from "./package-info.js";
import { peerDifferences, readRecordedPeers } from "./peer-dependencies.js";
import { formatReport } from "./report.js";
import { BASELINE_DIR } from "./update.js";

interface CheckOptions {
  dir: string;
  minSupportedVersion: string;
}

/** Returns the report of a failing check, or null when the package matches its baseline. */
export function checkBaseline({ dir, minSupportedVersion }: CheckOptions): string | null {
  const info = readPackageInfo(dir);
  const baselineDir = join(dir, BASELINE_DIR);
  const baselineEntry = join(baselineDir, "types", basename(info.typesEntry));
  if (!existsSync(baselineEntry)) {
    throw new ApiBaselineError(`${info.name} has no baseline: ${baselineEntry} does not exist`);
  }

  const { exportNames, removals, changes, invalidTags } = compareDeclarations({
    dir,
    baselineEntry,
    currentEntry: info.typesEntry,
    dependencyDirs: info.dependencies.map(({ typesEntry }) => dirname(typesEntry)),
  });
  const accepted = readAccepted(join(baselineDir, "accepted.json"), exportNames);
  return formatReport(info.name, {
    minSupportedVersion,
    removals: removals.filter(
      ({ deprecatedSince }) =>
        deprecatedSince === undefined || !gte(minSupportedVersion, deprecatedSince),
    ),
    changes: new Map([...changes].filter(([name]) => !accepted.has(name))),
    invalidTags,
    peers: peerDifferences(
      readRecordedPeers(join(baselineDir, "peer-dependencies.json")),
      info.peerDependencies,
    ),
  });
}
