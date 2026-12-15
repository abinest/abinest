import { readFile, lstat, readdir } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

import { ErrorCode, PLUGIN_ID_PATTERN, PLUGIN_LISTING_LIMITS } from "@abinest/contracts";

import { AppException } from "../common/errors/app.exception";

import { type ListingFiles } from "./plugins.types";

const LOCAL_LISTING_VERSION = "local";
const SCREENSHOT_DIR = "screenshots";
const SCREENSHOT_EXTENSIONS = new Set([".png", ".webp"]);

/** The one place a plugin id becomes a path, so no caller can leave the plugins directory. */
export function localPluginFolder(pluginsDir: string, pluginId: string): string | null {
  const root = resolve(pluginsDir);
  const folder = resolve(root, pluginId);
  if (!PLUGIN_ID_PATTERN.test(pluginId) || !folder.startsWith(root + sep)) {
    return null;
  }
  return folder;
}

/** Same layout the registry collects and `abinest pack` checks, read from the plugin's own folder. */
export async function scanLocalListing(folder: string): Promise<ListingFiles> {
  const [icon, changelog, screenshots] = await Promise.all([
    regularFile(folder, "icon.png"),
    regularFile(folder, "CHANGELOG.md"),
    screenshotFiles(folder),
  ]);
  return { version: LOCAL_LISTING_VERSION, icon, screenshots, changelog };
}

/** Rejects before reading, so an oversized or linked file never reaches memory. */
export async function readLocalListingFile(path: string, maxBytes: number): Promise<Buffer> {
  const stats = await lstat(path).catch(() => null);
  if (!stats?.isFile() || stats.size > maxBytes) {
    throw new AppException(ErrorCode.PLUGIN_DOWNLOAD_FAILED, {
      detail: "The plugin listing file could not be read.",
    });
  }
  return readFile(path);
}

async function regularFile(folder: string, name: string): Promise<string | null> {
  const stats = await lstat(join(folder, name)).catch(() => null);
  return stats?.isFile() ? name : null;
}

async function screenshotFiles(folder: string): Promise<string[]> {
  const dir = join(folder, SCREENSHOT_DIR);
  const stats = await lstat(dir).catch(() => null);
  if (!stats?.isDirectory()) {
    return [];
  }
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter(
      (entry) =>
        entry.isFile() &&
        !entry.name.startsWith(".") &&
        SCREENSHOT_EXTENSIONS.has(extname(entry.name)),
    )
    .map((entry) => `${SCREENSHOT_DIR}/${entry.name}`)
    .sort()
    .slice(0, PLUGIN_LISTING_LIMITS.screenshots);
}
