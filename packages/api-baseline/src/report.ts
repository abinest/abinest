import rsort from "semver/functions/rsort";

import { type InvalidTag } from "./deprecation-tags.js";
import { type Removal } from "./removals.js";
import { BASELINE_DIR } from "./update.js";

export interface Differences {
  minSupportedVersion: string;
  /** Removals that the deprecation policy does not allow. */
  removals: readonly Removal[];
  /** Reasons by export name. */
  changes: ReadonlyMap<string, readonly string[]>;
  invalidTags: readonly InvalidTag[];
  peers: readonly string[];
}

/** Null when there is nothing to report. */
export function formatReport(packageName: string, differences: Differences): string | null {
  const { minSupportedVersion, removals, changes, invalidTags, peers } = differences;
  const sections = [
    section(
      "Removed",
      removals.map((removal) => `${removal.path}: ${removalReason(removal, minSupportedVersion)}`),
    ),
    section(
      "Changed",
      [...changes].flatMap(([name, reasons]) => [name, ...indent(reasons)]),
    ),
    section(
      "Deprecated without a version",
      invalidTags.map(({ file, line, text }) => `${file}:${line}: ${text}`),
    ),
    section("Changed peerDependencies", peers),
  ].filter((lines) => lines.length > 0);
  return sections.length === 0
    ? null
    : [
        `${packageName} does not match its last release.`,
        "",
        ...sections.flat(),
        ...guidance(differences),
        "",
      ].join("\n");
}

function removalReason({ deprecatedSince }: Removal, minSupportedVersion: string): string {
  return deprecatedSince === undefined
    ? "not deprecated in the last release"
    : `deprecated since ${deprecatedSince}, but the minimum supported version is ${minSupportedVersion}`;
}

function section(title: string, lines: readonly string[]): string[] {
  return lines.length > 0 ? [`${title}:`, ...indent(lines), ""] : [];
}

function guidance({ removals, changes, invalidTags, peers }: Differences): string[] {
  const lines: string[] = [];
  if (removals.some(({ deprecatedSince }) => deprecatedSince === undefined)) {
    lines.push(
      "Restore an item that was not deprecated, or follow the deprecation policy: deprecate it now",
      "and remove it in a later release.",
    );
  }
  const [requiredVersion] = rsort(removals.flatMap(({ deprecatedSince }) => deprecatedSince ?? []));
  if (requiredVersion !== undefined) {
    lines.push(
      `Raise PLUGIN_MIN_SUPPORTED_VERSION in @abinest/contracts to at least ${requiredVersion} to remove the`,
      "deprecated items.",
    );
  }
  if (removals.length > 0) {
    lines.push(`An entry in ${BASELINE_DIR}/accepted.json does not cover a removal.`);
  }
  if (changes.size > 0) {
    lines.push(
      "Restore the changed exports. If existing plugins keep working, add the export with a reason",
      `to ${BASELINE_DIR}/accepted.json.`,
    );
  }
  if (invalidTags.length > 0) {
    lines.push(
      "Start the text of each @deprecated tag with the release that introduced the replacement, such",
      "as 0.4.0. Without a replacement, name the release that deprecates the item.",
    );
  }
  if (peers.length > 0) {
    lines.push(
      `If the peer dependency change is intended, update ${BASELINE_DIR}/peer-dependencies.json.`,
    );
  }
  lines.push(
    "Do not regenerate the baseline in a pull request: that hides the break. A release does it.",
  );
  return lines;
}

function indent(texts: readonly string[]): string[] {
  return texts.flatMap((text) => text.split("\n").map((line) => `  ${line}`));
}
