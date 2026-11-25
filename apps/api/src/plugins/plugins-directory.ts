import { constants } from "node:fs";
import { access, mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";

/** Installs extract here first; dot-prefixed so discovery never loads it as a plugin. */
export const PLUGIN_STAGING_DIR = ".staging";

export function pluginStagingRoot(pluginsDir: string): string {
  return join(pluginsDir, PLUGIN_STAGING_DIR);
}

const BACKUP_SUFFIX = "-old";

/** Where an update parks the previous plugin folder until the new one is running. */
export function pluginBackupPath(pluginsDir: string, pluginId: string): string {
  return join(pluginStagingRoot(pluginsDir), `${pluginId}${BACKUP_SUFFIX}`);
}

/**
 * Throws when the directory cannot be created or written: runtime installs would otherwise fail
 * only on first use, long after a misconfigured volume was deployed.
 */
export async function preparePluginsDir(pluginsDir: string): Promise<void> {
  try {
    await mkdir(pluginsDir, { recursive: true });
    await access(pluginsDir, constants.W_OK);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`plugins directory ${pluginsDir} is not writable: ${reason}`, {
      cause: error,
    });
  }
  await restoreInterruptedUpdates(pluginsDir);
  // Leftovers of an install interrupted by a crash or restart.
  await rm(pluginStagingRoot(pluginsDir), { recursive: true, force: true });
}

/**
 * An update that stopped between its two renames leaves the old version only as a backup.
 * Puts it back when its plugin folder is missing; backups of finished updates are left for the
 * staging cleanup.
 */
export async function restoreInterruptedUpdates(pluginsDir: string): Promise<void> {
  let entries: string[];
  try {
    entries = await readdir(pluginStagingRoot(pluginsDir));
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.endsWith(BACKUP_SUFFIX)) {
      continue;
    }
    const pluginId = entry.slice(0, -BACKUP_SUFFIX.length);
    if (pluginId.length === 0 || (await exists(join(pluginsDir, pluginId)))) {
      continue;
    }
    await rename(join(pluginStagingRoot(pluginsDir), entry), join(pluginsDir, pluginId));
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}
