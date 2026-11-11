import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { buildPlugin, PluginBuildError } from "./build.js";

describe("buildPlugin", () => {
  it("emits dist/index.js for a valid plugin", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    try {
      await mkdir(join(pluginRoot, "src"), { recursive: true });
      await writeFile(
        join(pluginRoot, "plugin.json"),
        JSON.stringify({ id: "hello", version: "0.0.1" }),
      );
      await writeFile(
        join(pluginRoot, "src/index.ts"),
        `export default { async start() { return; } };\n`,
      );
      await buildPlugin(pluginRoot);
      const js = await readFile(join(pluginRoot, "dist/index.js"), "utf8");
      assert.match(js, /start/);
      const mod: { default: { start: unknown } } = await import(
        pathToFileURL(join(pluginRoot, "dist/index.js")).href
      );
      assert.equal(typeof mod.default.start, "function");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("does not write a bundle when folder and id mismatch", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    try {
      await mkdir(join(pluginRoot, "src"), { recursive: true });
      await writeFile(
        join(pluginRoot, "plugin.json"),
        JSON.stringify({ id: "other", version: "0.0.1" }),
      );
      await writeFile(join(pluginRoot, "src/index.ts"), `export default { start() {} };\n`);
      await assert.rejects(() => buildPlugin(pluginRoot), PluginBuildError);
      await assert.rejects(() => readFile(join(pluginRoot, "dist/index.js")));
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});
