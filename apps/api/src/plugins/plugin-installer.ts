import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { isAbsolute, join, posix } from "node:path";

import { ErrorCode, pluginManifestSchema } from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";
import { Parser, type ReadEntry, x as extract } from "tar";

import { AppException } from "../common/errors/app.exception";

import { type RegistryRelease } from "./dto/registry-index.schema";
import { PluginRegistryClient } from "./plugin-registry.client";
import { pluginStagingRoot } from "./plugins-directory";

/** Plugin archives are small; this cap keeps a download bounded in the 512 MB container. */
export const MAX_PLUGIN_ARCHIVE_BYTES = 100 * 1024 * 1024;
const MAX_CHECKSUM_BYTES = 4 * 1024;

/** `OldFile` is the pre-POSIX regular-file flag; both mean a plain file. */
const FILE_TYPES = new Set<string>(["File", "OldFile"]);

export interface InstallableRelease {
  version: string;
  source: RegistryRelease;
}

class ArchiveInvalidError extends Error {}

/**
 * Downloads, verifies and unpacks one registry release into `PLUGINS_DIR/<id>`. The plugin
 * folder appears only through a single rename after every check passed, so a failure never
 * leaves a partial plugin behind. Knows nothing about install rows or launching.
 */
@Injectable()
export class PluginInstaller {
  private readonly logger = new Logger(PluginInstaller.name);

  constructor(private readonly registry: PluginRegistryClient) {}

  /** Returns the installed plugin root. */
  async install(
    pluginId: string,
    release: InstallableRelease,
    pluginsDir: string,
  ): Promise<string> {
    const staging = await this.stage(pluginId, release, pluginsDir);
    const target = join(pluginsDir, pluginId);
    try {
      await moveIntoPlace(staging, target);
      return target;
    } finally {
      // After a successful rename the staging path no longer exists, so this is a no-op.
      await rm(staging, { recursive: true, force: true });
    }
  }

  /**
   * Downloads, verifies and unpacks a release into a fresh folder inside the staging area and
   * returns its path. `PLUGINS_DIR/<id>` is never touched. On failure the folder is removed; on
   * success the caller owns it and must move it into place or remove it.
   */
  async stage(pluginId: string, release: InstallableRelease, pluginsDir: string): Promise<string> {
    const { archive, checksum } = release.source.assets;

    // The checksum is tiny and fails fast when a release listed by the append-only index is gone.
    const checksumText = (await this.registry.download(checksum.url, MAX_CHECKSUM_BYTES)).toString(
      "utf8",
    );
    const bytes = await this.registry.download(archive.url, MAX_PLUGIN_ARCHIVE_BYTES);
    this.verifyChecksum(bytes, checksumText, archive.name);

    const stagingRoot = pluginStagingRoot(pluginsDir);
    await mkdir(stagingRoot, { recursive: true });
    const staging = await mkdtemp(join(stagingRoot, `${pluginId}-`));
    try {
      await assertEntriesSafe(bytes);
      await unpack(bytes, staging);
      await assertManifest(staging, pluginId, release.version);
      return staging;
    } catch (error) {
      await rm(staging, { recursive: true, force: true });
      if (error instanceof ArchiveInvalidError) {
        this.logger.warn(
          `plugin ${pluginId}@${release.version} archive rejected: ${error.message}`,
        );
        throw new AppException(ErrorCode.PLUGIN_ARCHIVE_INVALID, {
          detail: "The plugin archive is invalid.",
          cause: error,
        });
      }
      throw error;
    }
  }

  private verifyChecksum(bytes: Buffer, checksumText: string, archiveName: string): void {
    const match = /^([0-9a-f]{64}) {2}(\S+)\n?$/.exec(checksumText);
    const actual = createHash("sha256").update(bytes).digest("hex");
    let reason: string | undefined;
    if (match?.[2] !== archiveName) {
      reason = "checksum file does not name the archive";
    } else if (match[1] !== actual) {
      reason = "archive SHA-256 does not match the checksum file";
    }
    if (reason) {
      this.logger.warn(`plugin archive ${archiveName} rejected: ${reason}`);
      throw new AppException(ErrorCode.PLUGIN_DOWNLOAD_FAILED, {
        detail: "The plugin archive failed its checksum.",
      });
    }
  }
}

/** First pass: only regular files and directories, every path relative and inside the root. */
async function assertEntriesSafe(bytes: Buffer): Promise<void> {
  const seen: { manifest: boolean; rejected?: string } = { manifest: false };
  const parser = new Parser({
    strict: true,
    onReadEntry: (entry: ReadEntry) => {
      const reason = entryProblem(entry);
      if (reason) {
        seen.rejected ??= reason;
      } else if (entry.path === "plugin.json") {
        seen.manifest = true;
      }
      entry.resume();
    },
  });
  await runParser(parser, bytes);

  if (seen.rejected) {
    throw new ArchiveInvalidError(seen.rejected);
  }
  if (!seen.manifest) {
    throw new ArchiveInvalidError("archive has no plugin.json at its root");
  }
}

function entryProblem(entry: ReadEntry): string | undefined {
  if (entry.type === "Directory") {
    return undefined;
  }
  if (!FILE_TYPES.has(entry.type)) {
    return `entry ${entry.path} has type ${entry.type}`;
  }
  const path = entry.path;
  const clean = posix.normalize(path);
  if (
    path.length === 0 ||
    isAbsolute(path) ||
    path.startsWith("/") ||
    /^[A-Za-z]:/.test(path) ||
    path.includes("\\") ||
    path.split("/").includes("..") ||
    clean !== path
  ) {
    return `entry path ${path} is not a plain relative path`;
  }
  return undefined;
}

/** Second pass: unpack regular files only, without trusting stored paths, modes or owners. */
async function unpack(bytes: Buffer, cwd: string): Promise<void> {
  const unpacker = extract({
    cwd,
    strict: true,
    preservePaths: false,
    preserveOwner: false,
    noChmod: true,
    filter: (_path, entry) => "type" in entry && FILE_TYPES.has(entry.type),
  });
  await runParser(unpacker, bytes);
}

/**
 * tar emits `finish` once every entry is processed (for an unpack, after files are written).
 * `once` rejects on `error`, which in strict mode carries every tar warning.
 */
async function runParser(stream: NodeJS.WritableStream & NodeJS.EventEmitter, bytes: Buffer) {
  try {
    const done = once(stream, "finish");
    stream.end(bytes);
    await done;
  } catch (error) {
    throw new ArchiveInvalidError(error instanceof Error ? error.message : String(error));
  }
}

async function assertManifest(root: string, pluginId: string, version: string): Promise<void> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(join(root, "plugin.json"), "utf8"));
  } catch {
    throw new ArchiveInvalidError("plugin.json is not readable JSON");
  }
  const parsed = pluginManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ArchiveInvalidError("plugin.json does not satisfy the manifest rules");
  }
  if (parsed.data.id !== pluginId || parsed.data.version !== version) {
    throw new ArchiveInvalidError(
      `plugin.json is ${parsed.data.id}@${parsed.data.version}, expected ${pluginId}@${version}`,
    );
  }
}

export async function moveIntoPlace(staging: string, target: string): Promise<void> {
  try {
    await rename(staging, target);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EEXIST" || code === "ENOTEMPTY") {
      throw new AppException(ErrorCode.PLUGIN_ALREADY_INSTALLED, { cause: error });
    }
    throw error;
  }
}
