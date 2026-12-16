import { createHash } from "node:crypto";
import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import * as tar from "tar";

import { buildPlugin, loadPluginManifest } from "./build.js";
import { PluginBuildError } from "./errors.js";
import { checkListing, engineUpperBoundWarnings } from "./listing.js";
import { silentBundlerLogger, type BundlerLogger } from "./log.js";

// Same constant npm uses, so archives never depend on file timestamps.
const ARCHIVE_MTIME = new Date("1985-10-26T08:15:00.000Z");
const ARCHIVE_FILE_MODE = 0o644;
const DEFAULT_OUT_DIR = "out";

export interface PackOptions {
  outDir?: string;
}

export type PluginBuilder = (root: string, log: BundlerLogger) => Promise<void>;

export interface PackResult {
  file: string;
  sha256: string;
  bytes: number;
}

export async function packPlugin(
  pluginRoot: string,
  options: PackOptions = {},
  log: BundlerLogger = silentBundlerLogger,
  build: PluginBuilder = buildPlugin,
): Promise<PackResult> {
  const { root, manifest } = await loadPluginManifest(pluginRoot);
  await checkListing(root, manifest);
  for (const warning of engineUpperBoundWarnings(manifest)) {
    log.warn(warning, { pluginId: manifest.id });
  }
  await build(root, log);
  const entries = await collectEntries(root, manifest);

  const outDir = resolve(options.outDir ?? join(root, DEFAULT_OUT_DIR));
  await mkdir(outDir, { recursive: true });

  const name = `${manifest.id}-${manifest.version}.tgz`;
  const file = join(outDir, name);
  const temp = join(outDir, `.${name}.tmp`);

  try {
    await tar.create(
      {
        file: temp,
        cwd: root,
        gzip: true,
        portable: true,
        mtime: ARCHIVE_MTIME,
        noDirRecurse: true,
        follow: false,
        // Otherwise a path that vanished after the checks is left out with only a warning.
        strict: true,
        // `portable` only clears group/other write bits, so a 0600 and a 0664 file would
        // still hash differently.
        onWriteEntry: (entry) => {
          entry.mode = ARCHIVE_FILE_MODE;
        },
      },
      entries,
    );
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }

  const bytes = await readFile(file);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  await writeFile(`${file}.sha256`, `${sha256}  ${name}\n`);

  log.info(`packed ${file}`, { pluginId: manifest.id, sha256, bytes: bytes.length });
  return { file, sha256, bytes: bytes.length };
}

interface ManifestFlags {
  ui?: boolean;
  storage?: boolean;
}

async function collectEntries(root: string, manifest: ManifestFlags): Promise<string[]> {
  const entries = new Set<string>();

  await requireFile(root, "plugin.json");
  entries.add("plugin.json");

  await requireFile(root, "dist/index.js");
  entries.add("dist/index.js");
  if (await isRegularFile(root, "dist/index.js.map")) {
    entries.add("dist/index.js.map");
  }

  if (manifest.ui === true) {
    await requireFile(root, "dist/ui.js");
    entries.add("dist/ui.js");
    if (await isRegularFile(root, "dist/ui.css")) {
      entries.add("dist/ui.css");
    }
  }

  if (manifest.storage === true) {
    await requireFile(root, "prisma.config.ts");
    await requireFile(root, "prisma/schema.prisma");
    entries.add("prisma.config.ts");
    entries.add("prisma/schema.prisma");
    for (const migration of await listFiles(root, "prisma/migrations")) {
      entries.add(migration);
    }
  }

  // Plain code-unit order, so the result never depends on readdir order or locale.
  return [...entries].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

async function requireFile(root: string, path: string): Promise<void> {
  const stats = await lstat(join(root, path)).catch(() => undefined);
  if (!stats) {
    throw new PluginBuildError(`${path} is missing`);
  }
  assertRegular(path, stats);
}

async function isRegularFile(root: string, path: string): Promise<boolean> {
  const stats = await lstat(join(root, path)).catch(() => undefined);
  if (!stats) {
    return false;
  }
  assertRegular(path, stats);
  return true;
}

function assertRegular(path: string, stats: { isFile(): boolean }): void {
  if (!stats.isFile()) {
    throw new PluginBuildError(`${path} must be a regular file, not a link or directory`);
  }
}

async function listFiles(root: string, dir: string): Promise<string[]> {
  const entries = await readdir(join(root, dir), { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...(await listFiles(root, path)));
    } else {
      assertRegular(path, entry);
      files.push(path);
    }
  }
  return files;
}
