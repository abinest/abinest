import { constants } from "node:fs";
import { access, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

/** Installs extract here first; dot-prefixed so discovery never loads it as a plugin. */
export const PLUGIN_STAGING_DIR = ".staging";

export function pluginStagingRoot(pluginsDir: string): string {
  return join(pluginsDir, PLUGIN_STAGING_DIR);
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
  // Leftovers of an install interrupted by a crash or restart.
  await rm(pluginStagingRoot(pluginsDir), { recursive: true, force: true });
}
