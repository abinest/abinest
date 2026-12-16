import { lstat, readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";

import {
  PLUGIN_CATEGORIES,
  PLUGIN_LISTING_LIMITS,
  detectPluginImageType,
  type PluginManifest,
} from "@abinest/contracts";
import {
  engineLowerBound,
  engineRangeHasUpperBound,
  PLUGIN_MIN_SUPPORTED_VERSION,
  startsBelowMinSupportedVersion,
} from "@abinest/contracts/plugin-engines";

import { PluginBuildError } from "./errors.js";

const SCREENSHOT_DIR = "screenshots";

const ENGINE_FIELDS = ["core", "sdk"] as const;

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
  for (const field of ENGINE_FIELDS) {
    if (startsBelowMinSupportedVersion(engines[field])) {
      problems.push(
        `engines.${field} "${engines[field]}" is below the minimum supported version ` +
          `${PLUGIN_MIN_SUPPORTED_VERSION}; use a range such as ">=${PLUGIN_MIN_SUPPORTED_VERSION}"`,
      );
    }
  }
  return problems;
}

export function engineUpperBoundWarnings({ engines }: PluginManifest): string[] {
  return ENGINE_FIELDS.filter((field) => engineRangeHasUpperBound(engines[field])).map(
    (field) =>
      `engines.${field} "${engines[field]}" has an upper bound, which hosts ignore; ` +
      `use ">=${engineLowerBound(engines[field]) ?? PLUGIN_MIN_SUPPORTED_VERSION}"`,
  );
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
