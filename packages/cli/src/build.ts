import { execFile } from "node:child_process";
import { access, mkdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { promisify } from "node:util";

import { pluginManifestSchema } from "@abinest/plugin-sdk-server";
import * as esbuild from "esbuild";

import { PluginBuildError } from "./errors.js";
import { silentBundlerLogger, type BundlerLogger } from "./log.js";
import { buildPanelEntry, watchPanelEntry } from "./panel-build.js";

const execFileAsync = promisify(execFile);

export const PLUGIN_BUNDLE_EXTERNALS = [
  "@abinest/plugin-sdk-server",
  "@prisma/adapter-pg",
  "@prisma/client",
  "@prisma/client/*",
  "pg",
];

export { PluginBuildError };

export type PrismaCliRunner = (args: string[], cwd: string) => Promise<void>;

export async function runPrismaCli(args: string[], cwd: string): Promise<void> {
  try {
    await execFileAsync("prisma", args, { cwd });
  } catch (error) {
    const stderr = error instanceof Error && "stderr" in error ? String(error.stderr) : "";
    const stdout = error instanceof Error && "stdout" in error ? String(error.stdout) : "";
    const detail = [stderr.trim(), stdout.trim()].filter(Boolean).join("\n");
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(detail ? `${message}\n${detail}` : message, { cause: error });
  }
}

export async function generatePrismaIfPresent(
  root: string,
  run: PrismaCliRunner = runPrismaCli,
): Promise<boolean> {
  try {
    await access(join(root, "prisma/schema.prisma"));
  } catch {
    return false;
  }
  await run(["generate", "--config", "prisma.config.ts"], root);
  return true;
}

export async function createOnlyMigration(
  root: string,
  name: string,
  run: PrismaCliRunner = runPrismaCli,
): Promise<void> {
  await run(["migrate", "dev", "--create-only", "--name", name], root);
}

export async function buildPlugin(
  pluginRoot: string,
  log: BundlerLogger = silentBundlerLogger,
  run: PrismaCliRunner = runPrismaCli,
): Promise<void> {
  const { root, id, ui } = await preparePluginRoot(pluginRoot);
  await generatePrismaIfPresent(root, run);
  await esbuild.build(esbuildOptions(root));
  log.info("built dist/index.js", { pluginId: id, out: "dist/index.js" });
  if (ui) {
    await buildPanelEntry(root);
    log.info("built dist/ui.js", { pluginId: id, out: "dist/ui.js" });
  }
}

export interface PluginWatcher {
  dispose(): Promise<void>;
}

export async function watchPlugin(
  pluginRoot: string,
  log: BundlerLogger = silentBundlerLogger,
  run: PrismaCliRunner = runPrismaCli,
): Promise<PluginWatcher> {
  const { root, id, ui } = await preparePluginRoot(pluginRoot);
  await generatePrismaIfPresent(root, run);
  log.info("watching plugin", {
    pluginId: id,
    root,
    src: "src/index.ts",
    out: "dist/index.js",
    external: PLUGIN_BUNDLE_EXTERNALS.join(","),
  });

  let builds = 0;
  const context = await esbuild.context({
    ...esbuildOptions(root),
    plugins: [
      {
        name: "cli-watch-log",
        setup(build) {
          build.onEnd((result) => {
            builds += 1;
            if (result.errors.length > 0) {
              log.error("rebuild failed", {
                pluginId: id,
                errors: result.errors.map((error) => error.text),
              });
              return;
            }
            const message = builds === 1 ? "built dist/index.js" : "rebuilt dist/index.js";
            log.info(message, { pluginId: id, out: "dist/index.js" });
          });
        },
      },
    ],
  });
  await context.watch();
  if (!ui) {
    return context;
  }
  try {
    const panel = await watchPanelEntry(root, id, log);
    return {
      dispose: async () => {
        await Promise.all([context.dispose(), panel.close()]);
      },
    };
  } catch (error) {
    await context.dispose();
    throw error;
  }
}

async function preparePluginRoot(
  pluginRoot: string,
): Promise<{ root: string; id: string; ui: boolean }> {
  const root = pluginRoot.replace(/\/$/, "");
  const folder = basename(root);
  const raw = await readFile(join(root, "plugin.json"), "utf8");
  const manifest = pluginManifestSchema.parse(JSON.parse(raw) as unknown);

  if (manifest.id !== folder) {
    throw new PluginBuildError(
      `plugin.json id "${manifest.id}" must match folder name "${folder}"`,
    );
  }

  await mkdir(join(root, "dist"), { recursive: true });
  return { root, id: manifest.id, ui: manifest.ui === true };
}

function esbuildOptions(root: string): esbuild.BuildOptions {
  return {
    absWorkingDir: root,
    entryPoints: ["src/index.ts"],
    outfile: "dist/index.js",
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    logLevel: "silent",
    sourcemap: "external",
    // Prisma 7 generated client imports nested paths such as
    // `@prisma/client/runtime/client`. esbuild `*` does not match `/`, so an
    // `external` glob of `@prisma/client/*` still bundles that CJS runtime and
    // turns `require("node:path")` into a throw in ESM.
    packages: "external",
    external: PLUGIN_BUNDLE_EXTERNALS,
  };
}
