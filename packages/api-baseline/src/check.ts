import { existsSync } from "node:fs";
import { basename, join } from "node:path";

import { readAccepted } from "./accepted.js";
import { compareDeclarations } from "./compare.js";
import { ApiBaselineError } from "./errors.js";
import { readPackageInfo } from "./package-info.js";
import { peerDifferences, readRecordedPeers } from "./peer-dependencies.js";
import { BASELINE_DIR } from "./update.js";

/** Returns the report of a failing check, or null when the package matches its baseline. */
export function checkBaseline(dir: string): string | null {
  const info = readPackageInfo(dir);
  const baselineDir = join(dir, BASELINE_DIR);
  const baselineEntry = join(baselineDir, "types", basename(info.typesEntry));
  if (!existsSync(baselineEntry)) {
    throw new ApiBaselineError(`${info.name} has no baseline: ${baselineEntry} does not exist`);
  }

  const { exportNames, failures } = compareDeclarations({
    dir,
    baselineEntry,
    currentEntry: info.typesEntry,
  });
  const accepted = readAccepted(join(baselineDir, "accepted.json"), exportNames);
  const breaks = [...failures].filter(([name]) => !accepted.has(name));
  const peers = peerDifferences(
    readRecordedPeers(join(baselineDir, "peer-dependencies.json")),
    info.peerDependencies,
  );
  return breaks.length + peers.length > 0 ? formatReport(info.name, breaks, peers) : null;
}

function formatReport(
  packageName: string,
  breaks: readonly (readonly [string, readonly string[]])[],
  peers: readonly string[],
): string {
  const lines = [`${packageName} does not match its last release.`, ""];
  for (const [name, reasons] of breaks) {
    lines.push(`  ${name}`, ...indent(reasons), "");
  }
  if (peers.length > 0) {
    lines.push("  peerDependencies", ...indent(peers), "");
  }
  if (breaks.length > 0) {
    lines.push(
      "Restore the listed exports, or remove them under the deprecation policy: deprecate in one",
      "release, remove in a later one. If existing plugins keep working, add the export with a",
      `reason to ${BASELINE_DIR}/accepted.json.`,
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
