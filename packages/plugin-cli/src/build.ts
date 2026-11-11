import { readFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";

import { pluginManifestSchema } from "@app/plugin-sdk-server";
import * as esbuild from "esbuild";

export class PluginBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PluginBuildError";
  }
}

export async function buildPlugin(pluginRoot: string): Promise<void> {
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
  await esbuild.build({
    absWorkingDir: root,
    entryPoints: ["src/index.ts"],
    outfile: "dist/index.js",
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    logLevel: "silent",
    external: ["@app/plugin-sdk-server"],
  });
}
