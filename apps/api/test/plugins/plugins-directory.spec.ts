import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { pluginStagingRoot, preparePluginsDir } from "../../src/plugins/plugins-directory";

describe("preparePluginsDir", () => {
  let base: string;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "plugins-dir-"));
  });

  afterEach(async () => {
    await chmod(base, 0o755).catch(() => undefined);
    await rm(base, { recursive: true, force: true });
  });

  it("creates a missing directory with its parents", async () => {
    const dir = join(base, "data", "plugins");
    await preparePluginsDir(dir);
    expect(existsSync(dir)).toBe(true);
  });

  it("removes a leftover staging folder", async () => {
    const leftover = join(pluginStagingRoot(base), "hello-plugin-abc");
    await mkdir(leftover, { recursive: true });
    await writeFile(join(leftover, "plugin.json"), "{}");
    await preparePluginsDir(base);
    expect(existsSync(pluginStagingRoot(base))).toBe(false);
  });

  it("keeps installed plugin folders", async () => {
    await mkdir(join(base, "hello-plugin"));
    await preparePluginsDir(base);
    expect(existsSync(join(base, "hello-plugin"))).toBe(true);
  });

  // Root ignores file modes, so the check only means something for a regular user.
  const asRoot = process.getuid?.() === 0;
  (asRoot ? it.skip : it)("throws naming a read-only directory", async () => {
    await chmod(base, 0o555);
    await expect(preparePluginsDir(base)).rejects.toThrow(
      `plugins directory ${base} is not writable`,
    );
  });
});
