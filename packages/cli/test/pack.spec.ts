import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import * as tar from "tar";

import { PluginBuildError } from "../src/errors.js";
import { packPlugin, type PackOptions, type PluginBuilder } from "../src/pack.js";

const noBuild: PluginBuilder = async () => {
  return;
};

function pack(root: string, options: PackOptions = {}, build: PluginBuilder = noBuild) {
  return packPlugin(root, options, undefined, build);
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

interface FixtureOptions {
  manifest?: Record<string, unknown>;
  folder?: string;
  files?: Record<string, string>;
}

const BASE_FILES: Record<string, string> = {
  "dist/index.js": "export default {};\n",
  "dist/index.js.map": "{}",
};

async function withPlugin(
  options: FixtureOptions,
  run: (root: string, parent: string) => Promise<void>,
): Promise<void> {
  const parent = await mkdtemp(join(tmpdir(), "pack-"));
  const root = join(parent, options.folder ?? "hello");
  try {
    await mkdir(root, { recursive: true });
    await writeFile(
      join(root, "plugin.json"),
      JSON.stringify({
        id: "hello",
        version: "0.0.1",
        engines: { core: "^0.1.0", sdk: "^0.1.0" },
        ...options.manifest,
      }),
    );
    const files = { ...BASE_FILES, ...options.files };
    for (const [path, content] of Object.entries(files)) {
      await mkdir(join(root, path, ".."), { recursive: true });
      await writeFile(join(root, path), content);
    }
    await run(root, parent);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
}

interface ArchiveEntry {
  path: string;
  mode: number | undefined;
  mtime: string | undefined;
  type: string;
}

async function listArchive(file: string): Promise<ArchiveEntry[]> {
  const entries: ArchiveEntry[] = [];
  await tar.list({
    file,
    onReadEntry: (entry) =>
      entries.push({
        path: entry.path,
        mode: entry.mode,
        mtime: entry.mtime?.toISOString(),
        type: entry.type,
      }),
  });
  return entries;
}

async function archivePaths(file: string): Promise<string[]> {
  return (await listArchive(file)).map((entry) => entry.path);
}

const STORAGE_FILES = {
  "prisma.config.ts": "export default {};\n",
  "prisma/schema.prisma": 'datasource db { provider = "postgresql" }\n',
  "prisma/migrations/migration_lock.toml": 'provider = "postgresql"\n',
  "prisma/migrations/2026_init/migration.sql": "SELECT 1;\n",
};

describe("packPlugin", () => {
  it("writes <id>-<version>.tgz into out/ by default", async () => {
    await withPlugin({}, async (root) => {
      const result = await pack(root);
      assert.equal(result.file, join(root, "out", "hello-0.0.1.tgz"));
      assert.deepEqual(
        (await readdir(root)).filter((name) => name.endsWith(".tgz")),
        [],
      );
      assert.ok(result.bytes > 0);
    });
  });

  it("overwrites an existing archive", async () => {
    await withPlugin({}, async (root) => {
      await mkdir(join(root, "out"));
      await writeFile(join(root, "out", "hello-0.0.1.tgz"), "stale");
      const result = await pack(root);
      const bytes = await readFile(result.file);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), result.sha256);
      assert.notEqual(bytes.toString(), "stale");
    });
  });

  it("packs exactly the manifest and server build for a server-only plugin", async () => {
    await withPlugin(
      {
        files: {
          "src/index.ts": "export default {};",
          "package.json": "{}",
          "node_modules/x/index.js": "",
          ".DS_Store": "",
          "dist/ui.js": "stale panel build",
          "dist/ui.css": "stale",
        },
      },
      async (root) => {
        const { file } = await pack(root);
        assert.deepEqual(await archivePaths(file), [
          "dist/index.js",
          "dist/index.js.map",
          "plugin.json",
        ]);
      },
    );
  });

  it("includes the panel build when ui is true", async () => {
    await withPlugin(
      {
        manifest: { ui: true },
        files: { "dist/ui.js": "export {};", "dist/ui.css": ".a{}" },
      },
      async (root) => {
        const { file } = await pack(root);
        assert.deepEqual(await archivePaths(file), [
          "dist/index.js",
          "dist/index.js.map",
          "dist/ui.css",
          "dist/ui.js",
          "plugin.json",
        ]);
      },
    );
  });

  it("omits ui.css when the panel entry has no styles", async () => {
    await withPlugin(
      { manifest: { ui: true }, files: { "dist/ui.js": "export {};" } },
      async (root) => {
        const { file } = await pack(root);
        assert.ok(!(await archivePaths(file)).includes("dist/ui.css"));
      },
    );
  });

  it("fails when ui is true and dist/ui.js is missing", async () => {
    await withPlugin({ manifest: { ui: true } }, async (root) => {
      await assert.rejects(() => pack(root), PluginBuildError);
      assert.deepEqual(
        (await readdir(root)).filter((name) => name.endsWith(".tgz")),
        [],
      );
    });
  });

  it("includes prisma files when storage is true", async () => {
    await withPlugin(
      {
        manifest: { storage: true },
        files: { ...STORAGE_FILES, "prisma/migrations/.hidden": "x", "src/generated/a.ts": "" },
      },
      async (root) => {
        const { file } = await pack(root);
        assert.deepEqual(await archivePaths(file), [
          "dist/index.js",
          "dist/index.js.map",
          "plugin.json",
          "prisma.config.ts",
          "prisma/migrations/2026_init/migration.sql",
          "prisma/migrations/migration_lock.toml",
          "prisma/schema.prisma",
        ]);
      },
    );
  });

  it("omits prisma files when storage is false", async () => {
    await withPlugin({ files: STORAGE_FILES }, async (root) => {
      const { file } = await pack(root);
      assert.ok(!(await archivePaths(file)).some((path) => path.startsWith("prisma")));
    });
  });

  it("fails when storage is true and the schema is missing", async () => {
    await withPlugin(
      {
        manifest: { storage: true },
        files: { "prisma.config.ts": "export default {};" },
      },
      async (root) => {
        await assert.rejects(() => pack(root), /prisma\/schema\.prisma is missing/);
        assert.deepEqual(
          (await readdir(root)).filter((name) => name.endsWith(".tgz")),
          [],
        );
      },
    );
  });

  it("fails when storage is true and prisma.config.ts is missing", async () => {
    await withPlugin(
      {
        manifest: { storage: true },
        files: { "prisma/schema.prisma": "x" },
      },
      async (root) => {
        await assert.rejects(() => pack(root), /prisma\.config\.ts is missing/);
      },
    );
  });

  it("rejects a symlinked build output", async () => {
    await withPlugin({}, async (root) => {
      await writeFile(join(root, "real.js"), "x");
      await rm(join(root, "dist/index.js"));
      await symlink(join(root, "real.js"), join(root, "dist/index.js"));
      await assert.rejects(() => pack(root), /regular file/);
      assert.deepEqual(
        (await readdir(root)).filter((name) => name.endsWith(".tgz")),
        [],
      );
    });
  });

  it("rejects a symlink inside prisma/migrations", async () => {
    await withPlugin({ manifest: { storage: true }, files: STORAGE_FILES }, async (root) => {
      await symlink(join(root, "plugin.json"), join(root, "prisma/migrations/link.sql"));
      await assert.rejects(() => pack(root), /regular file/);
    });
  });

  it("fails when dist/index.js is missing after the build", async () => {
    await withPlugin({}, async (root) => {
      await rm(join(root, "dist"), { recursive: true });
      await assert.rejects(() => pack(root), /dist\/index\.js is missing/);
      assert.deepEqual(
        (await readdir(root)).filter((name) => name.endsWith(".tgz")),
        [],
      );
    });
  });

  it("writes nothing when engines is missing", async () => {
    await withPlugin({ manifest: { engines: undefined } }, async (root) => {
      await assert.rejects(() => pack(root));
      assert.equal(await exists(join(root, "out")), false);
      assert.deepEqual(
        (await readdir(root)).filter((name) => name.includes(".tgz")),
        [],
      );
    });
  });

  it("writes nothing when an engines range is invalid", async () => {
    await withPlugin(
      { manifest: { engines: { core: "^0.1.0", sdk: "not a range" } } },
      async (root) => {
        await assert.rejects(() => pack(root));
        assert.equal(await exists(join(root, "out")), false);
        assert.deepEqual(
          (await readdir(root)).filter((name) => name.includes(".tgz")),
          [],
        );
      },
    );
  });

  describe("SDK engines check", () => {
    const SOURCE = { "src/index.ts": "export default { start() {} };\n" };

    function sdkFiles(version: string): Record<string, string> {
      return {
        "node_modules/@abinest/plugin-sdk-server/package.json": JSON.stringify({
          name: "@abinest/plugin-sdk-server",
          version,
          main: "index.js",
        }),
        "node_modules/@abinest/plugin-sdk-server/index.js": "exports.definePlugin = (d) => d;\n",
      };
    }

    it("writes nothing when the resolved SDK does not satisfy engines.sdk", async () => {
      await withPlugin({ files: { ...SOURCE, ...sdkFiles("0.3.0") } }, async (root, parent) => {
        const outDir = join(parent, "artifacts");
        await assert.rejects(
          () => packPlugin(root, { outDir }),
          /engines\.sdk \^0\.1\.0 is not satisfied by @abinest\/plugin-sdk-server 0\.3\.0/,
        );
        assert.equal(await exists(outDir), false);
        assert.equal(await exists(join(root, "out")), false);
      });
    });

    it("warns and writes the archive when the SDK cannot be resolved", async () => {
      await withPlugin({ files: SOURCE }, async (root) => {
        const warnings: string[] = [];
        const log = {
          info: () => undefined,
          warn: (message: string) => {
            warnings.push(message);
          },
          error: () => undefined,
        };
        const result = await packPlugin(root, {}, log);
        assert.ok(await exists(result.file));
        assert.ok(await exists(`${result.file}.sha256`));
        assert.equal(warnings.length, 1);
        assert.match(warnings[0] ?? "", /cannot resolve @abinest\/plugin-sdk-server/);
      });
    });
  });

  it("runs the build before collecting files", async () => {
    await withPlugin({ files: { "dist/index.js": "old" } }, async (root) => {
      await rm(join(root, "dist"), { recursive: true });
      const built: string[] = [];
      const { file } = await pack(root, {}, async (pluginRoot) => {
        built.push(pluginRoot);
        await mkdir(join(pluginRoot, "dist"));
        await writeFile(join(pluginRoot, "dist/index.js"), "export default {};\n");
      });
      assert.deepEqual(built, [root]);
      assert.deepEqual(await archivePaths(file), ["dist/index.js", "plugin.json"]);
    });
  });

  it("writes nothing when the build fails", async () => {
    await withPlugin({}, async (root, parent) => {
      const outDir = join(parent, "artifacts");
      await assert.rejects(
        () =>
          pack(root, { outDir }, async () => {
            throw new PluginBuildError("build exploded");
          }),
        /build exploded/,
      );
      assert.equal(await exists(join(root, "out")), false);
      assert.equal(await exists(outDir), false);
    });
  });

  it("names the archive from the manifest when the folder name differs from the id", async () => {
    await withPlugin({ folder: "hello-copy" }, async (root) => {
      const result = await pack(root);
      assert.equal(result.file, join(root, "out", "hello-0.0.1.tgz"));
      assert.deepEqual(await archivePaths(result.file), [
        "dist/index.js",
        "dist/index.js.map",
        "plugin.json",
      ]);
    });
  });

  it("stores entries at the root with fixed mode and mtime and no directories", async () => {
    await withPlugin({ manifest: { storage: true }, files: STORAGE_FILES }, async (root) => {
      const { file } = await pack(root);
      const entries = await listArchive(file);
      assert.ok(entries.length > 0);
      for (const entry of entries) {
        assert.equal(entry.type, "File");
        assert.ok(!entry.path.startsWith("/") && !entry.path.includes(".."));
        assert.ok(!entry.path.startsWith("package/") && !entry.path.startsWith("hello/"));
        assert.equal(entry.mode, 0o644);
        assert.equal(entry.mtime, "1985-10-26T08:15:00.000Z");
      }
      assert.ok(entries.some((entry) => entry.path === "plugin.json"));
    });
  });

  it("produces the same digest after mtimes and modes change", async () => {
    await withPlugin({ manifest: { storage: true }, files: STORAGE_FILES }, async (root) => {
      const first = await pack(root);
      await chmod(join(root, "dist/index.js"), 0o600);
      await chmod(join(root, "plugin.json"), 0o664);
      await utimes(join(root, "dist/index.js"), new Date(), new Date(2001, 1, 1));
      const second = await pack(root);
      assert.equal(second.sha256, first.sha256);
    });
  });

  it("writes an OS-neutral gzip header", async () => {
    await withPlugin({}, async (root) => {
      const { file } = await pack(root);
      const header = (await readFile(file)).subarray(0, 10);
      assert.deepEqual([...header.subarray(4, 8)], [0, 0, 0, 0]);
      assert.equal(header[9], 255);
    });
  });

  it("writes a sha256sum-compatible checksum file", async () => {
    await withPlugin({}, async (root) => {
      const { file, sha256 } = await pack(root);
      const bytes = await readFile(file);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256);
      assert.equal(await readFile(`${file}.sha256`, "utf8"), `${sha256}  hello-0.0.1.tgz\n`);
    });
  });

  it("writes into --out and creates it when missing", async () => {
    await withPlugin({}, async (root, parent) => {
      const outDir = join(parent, "artifacts", "nested");
      const { file } = await pack(root, { outDir });
      assert.equal(file, join(outDir, "hello-0.0.1.tgz"));
      assert.deepEqual((await readdir(outDir)).sort(), [
        "hello-0.0.1.tgz",
        "hello-0.0.1.tgz.sha256",
      ]);
      assert.deepEqual(
        (await readdir(root)).filter((name) => name.endsWith(".tgz")),
        [],
      );
    });
  });
});
