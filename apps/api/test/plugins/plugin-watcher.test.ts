import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { PluginFileWatcher, type WatchFn } from "../../src/plugins/plugin-file-watcher";

// Real chokidar against a temp dir; jest cannot load the ESM-only package.
async function realWatch(): Promise<WatchFn> {
  const { watch } = await import("chokidar");
  return (paths) => watch(paths, { ignoreInitial: true });
}

async function waitFor(check: () => boolean, ms = 5000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!check()) {
    assert.ok(Date.now() < deadline, "timed out waiting for reload");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

describe("PluginFileWatcher with chokidar", () => {
  it("reloads when dist/index.js is created after start (dist/ missing)", async () => {
    const dir = await mkdtemp(join(tmpdir(), "plugin-watch-"));
    const root = join(dir, "hello");
    await mkdir(root, { recursive: true });
    await writeFile(join(root, "plugin.json"), "{}");
    const reloads: string[] = [];
    const watcher = new PluginFileWatcher(
      (id) => {
        reloads.push(id);
        return Promise.resolve();
      },
      await realWatch(),
      100,
    );
    try {
      watcher.start([
        {
          pluginId: "hello",
          root,
          manifest: { id: "hello", version: "0.0.1", engines: { core: "^0.1.0", sdk: "^0.1.0" } },
        },
      ]);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await mkdir(join(root, "dist"));
      await writeFile(join(root, "dist/index.js"), "export default {};");
      await waitFor(() => reloads.length >= 1);
      assert.deepEqual(reloads, ["hello"]);

      await writeFile(join(root, "plugin.json"), '{"id":"hello"}');
      await waitFor(() => reloads.length >= 2);
    } finally {
      await watcher.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
