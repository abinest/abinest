import { existsSync } from "node:fs";
import { basename, join } from "node:path";

import gte from "semver/functions/gte";
import rsort from "semver/functions/rsort";

import { readAccepted } from "./accepted.js";
import { compareDeclarations } from "./compare.js";
import { ApiBaselineError } from "./errors.js";
import { readPackageInfo } from "./package-info.js";
import { peerDifferences, readRecordedPeers } from "./peer-dependencies.js";
import { type Removal } from "./removals.js";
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

  const { exportNames, removals, changes } = compareDeclarations({
    dir,
    baselineEntry,
    currentEntry: info.typesEntry,
  });
  const accepted = readAccepted(join(baselineDir, "accepted.json"), exportNames);
  const blocked = removals.filter(
    ({ exportName, deprecatedSince }) =>
      !accepted.has(exportName) &&
      (deprecatedSince === undefined || !gte(minSupportedVersion, deprecatedSince)),
  );
  const breaks = new Map([...changes].filter(([name]) => !accepted.has(name)));
  for (const removal of blocked) {
    const reasons = breaks.get(removal.exportName) ?? [];
    breaks.set(removal.exportName, [...reasons, removalReason(removal, minSupportedVersion)]);
  }
  const requiredVersion = rsort(blocked.flatMap(({ deprecatedSince }) => deprecatedSince ?? []))[0];
  const peers = peerDifferences(
    readRecordedPeers(join(baselineDir, "peer-dependencies.json")),
    info.peerDependencies,
  );
  return breaks.size + peers.length > 0
    ? formatReport(info.name, breaks, requiredVersion, peers)
    : null;
}

function removalReason({ path, deprecatedSince }: Removal, minSupportedVersion: string): string {
  return deprecatedSince === undefined
    ? `${path} removed: not deprecated in the last release`
    : `${path} removed: deprecated since ${deprecatedSince}, ` +
        `but the minimum supported version is ${minSupportedVersion}`;
}

function formatReport(
  packageName: string,
  breaks: ReadonlyMap<string, readonly string[]>,
  requiredVersion: string | undefined,
  peers: readonly string[],
): string {
  const lines = [`${packageName} does not match its last release.`, ""];
  for (const [name, reasons] of breaks) {
    lines.push(`  ${name}`, ...indent(reasons), "");
  }
  if (peers.length > 0) {
    lines.push("  peerDependencies", ...indent(peers), "");
  }
  if (breaks.size > 0) {
    lines.push(
      "Restore the listed exports, or remove them under the deprecation policy: deprecate in one",
      "release, remove in a later one. If existing plugins keep working, add the export with a",
      `reason to ${BASELINE_DIR}/accepted.json.`,
    );
  }
  if (requiredVersion !== undefined) {
    lines.push(
      "To remove what is already deprecated, raise PLUGIN_MIN_SUPPORTED_VERSION in",
      `@abinest/contracts to at least ${requiredVersion}.`,
    );
  }
  if (peers.length > 0) {
    lines.push(
      `If the peer dependency change is intended, update ${BASELINE_DIR}/peer-dependencies.json.`,
    );
  }
  lines.push(
    "Do not regenerate the baseline in a pull request: that hides the break. A release does it.",
    "",
  );
  return lines.join("\n");
}

function indent(texts: readonly string[]): string[] {
  return texts.flatMap((text) => text.split("\n").map((line) => `    ${line}`));
}
