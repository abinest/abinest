import { lstat, readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";

import {
  PLUGIN_CATEGORIES,
  PLUGIN_LISTING_LIMITS,
  detectPluginImageType,
  type PluginManifest,
} from "@abinest/contracts";
import {
  declaredEngineRange,
  engineLowerBound,
  engineRangeHasUpperBound,
  PLUGIN_ENGINES_ABINEST_SINCE,
  PLUGIN_MIN_SUPPORTED_VERSION,
  startsBelowAbinestKeyVersion,
  startsBelowMinSupportedVersion,
  type DeclaredEngineRange,
} from "@abinest/contracts/plugin-engines";

import { PluginBuildError } from "./errors.js";

const SCREENSHOT_DIR = "screenshots";

const IMAGE_NAMES = { "image/png": "PNG", "image/webp": "WebP" } as const;

type ImageType = keyof typeof IMAGE_NAMES;

const SCREENSHOT_TYPES = new Map<string, ImageType>([
  [".png", "image/png"],
  [".webp", "image/webp"],
]);

export async function checkListing(root: string, manifest: PluginManifest): Promise<void> {
  const problems = [
    ...manifestProblems(manifest),
    ...(await imageProblems(root, "icon.png", "image/png", PLUGIN_LISTING_LIMITS.iconBytes)),
    ...(await screenshotProblems(root)),
  ];
  if (problems.length > 0) {
    throw new PluginBuildError(
      ["the plugin listing is incomplete:", ...problems.map((text) => `  - ${text}`)].join("\n"),
    );
  }
}

function manifestProblems({ name, description, category, engines }: PluginManifest): string[] {
  const problems: string[] = [];
  const categories = PLUGIN_CATEGORIES.join(", ");
  if (name === undefined) {
    problems.push("name is missing in plugin.json");
  }
  if (description === undefined) {
    problems.push("description is missing in plugin.json");
  }
  if (category === undefined) {
    problems.push(`category is missing in plugin.json; use one of ${categories}`);
  } else if (!PLUGIN_CATEGORIES.some((known) => known === category)) {
    problems.push(`category "${category}" is not one of ${categories}`);
  }
  const { field, range } = declaredEngineRange(engines);
  if (startsBelowMinSupportedVersion(range)) {
    problems.push(
      `engines.${field} "${range}" is below the minimum supported version ` +
        `${PLUGIN_MIN_SUPPORTED_VERSION}; use a range such as ">=${oldestSuggestion(field)}"`,
    );
  }
  return problems;
}

export function enginePackWarnings({ engines }: PluginManifest): string[] {
  const declared = declaredEngineRange(engines);
  const { field, range } = declared;
  const warnings: string[] = [];
  if (engineRangeHasUpperBound(range)) {
    warnings.push(
      `engines.${field} "${range}" has an upper bound, which hosts ignore; ` +
        `use ">=${suggestedLowerBound(declared)}"`,
    );
  }
  if (field === "abinest" && startsBelowAbinestKeyVersion(range)) {
    warnings.push(
      `engines.abinest "${range}" admits hosts older than ${PLUGIN_ENGINES_ABINEST_SINCE}, ` +
        `which cannot read engines.abinest; use ">=${PLUGIN_ENGINES_ABINEST_SINCE}"`,
    );
  }
  return warnings;
}

/** @deprecated 0.3.0 Remove with `PLUGIN_ENGINES_ABINEST_SINCE` and suggest `PLUGIN_MIN_SUPPORTED_VERSION`. */
function oldestSuggestion(field: DeclaredEngineRange["field"]): string {
  return field === "abinest" ? PLUGIN_ENGINES_ABINEST_SINCE : PLUGIN_MIN_SUPPORTED_VERSION;
}

function suggestedLowerBound({ field, range }: DeclaredEngineRange): string {
  if (field === "abinest" && startsBelowAbinestKeyVersion(range)) {
    return PLUGIN_ENGINES_ABINEST_SINCE;
  }
  return engineLowerBound(range) ?? oldestSuggestion(field);
}

async function screenshotProblems(root: string): Promise<string[]> {
  const stats = await lstat(join(root, SCREENSHOT_DIR)).catch(() => undefined);
  if (!stats?.isDirectory()) {
    return [`${SCREENSHOT_DIR}/ is missing or not a directory`];
  }

  const entries = await readdir(join(root, SCREENSHOT_DIR));
  const names = entries.filter((name) => !name.startsWith(".")).sort();
  const problems: string[] = [];
  if (names.length === 0 || names.length > PLUGIN_LISTING_LIMITS.screenshots) {
    problems.push(
      `${SCREENSHOT_DIR}/ must hold 1 to ${PLUGIN_LISTING_LIMITS.screenshots} files, ` +
        `found ${names.length}`,
    );
  }
  for (const name of names) {
    const path = `${SCREENSHOT_DIR}/${name}`;
    const type = SCREENSHOT_TYPES.get(extname(name));
    if (type === undefined) {
      problems.push(`${path} is not a .png or .webp file`);
      continue;
    }
    problems.push(
      ...(await imageProblems(root, path, type, PLUGIN_LISTING_LIMITS.screenshotBytes)),
    );
  }
  return problems;
}

async function imageProblems(
  root: string,
  path: string,
  type: ImageType,
  maxBytes: number,
): Promise<string[]> {
  const stats = await lstat(join(root, path)).catch(() => undefined);
  if (!stats) {
    return [`${path} is missing`];
  }
  if (!stats.isFile()) {
    return [`${path} must be a regular file, not a link or directory`];
  }
  if (stats.size > maxBytes) {
    return [`${path} is larger than ${maxBytes / 1024} KiB`];
  }
  const content = await readFile(join(root, path));
  return detectPluginImageType(content) === type
    ? []
    : [`${path} is not a ${IMAGE_NAMES[type]} file`];
}
