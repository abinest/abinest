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

import { LISTED_MANIFEST, LISTING_FILES, PNG_BYTES, WEBP_BYTES } from "./listing-fixture.js";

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
  files?: Record<string, string | Uint8Array>;
}

const BASE_FILES: Record<string, string | Uint8Array> = {
  "dist/index.js": "export default {};\n",
  "dist/index.js.map": "{}",
  ...LISTING_FILES,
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
      JSON.stringify({ ...LISTED_MANIFEST, ...options.manifest }),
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

  const invalidEngines = [
    { title: "an engines range is invalid", engines: { abinest: "not a range" } },
    {
      title: "engines declares both forms",
      engines: { abinest: ">=0.3.0", core: ">=0.3.0", sdk: ">=0.3.0" },
    },
  ];

  for (const { title, engines } of invalidEngines) {
    it(`writes nothing when ${title}`, async () => {
      await withPlugin({ manifest: { engines } }, async (root) => {
        await assert.rejects(() => pack(root));
        assert.equal(await exists(join(root, "out")), false);
        assert.deepEqual(
          (await readdir(root)).filter((name) => name.includes(".tgz")),
          [],
        );
      });
    });
  }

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

    it("writes nothing when the resolved SDK is older than the lower bound of the engines range", async () => {
      const options = {
        manifest: { engines: { abinest: ">=0.3.0" } },
        files: { ...SOURCE, ...sdkFiles("0.2.0") },
      };
      await withPlugin(options, async (root, parent) => {
        const outDir = join(parent, "artifacts");
        await assert.rejects(
          () => packPlugin(root, { outDir }),
          /engines\.abinest >=0\.3\.0 needs @abinest\/plugin-sdk-server 0\.3\.0 or newer, resolved 0\.2\.0/,
        );
        assert.equal(await exists(outDir), false);
        assert.equal(await exists(join(root, "out")), false);
      });
    });

    it("packs when only the deprecated engines.sdk starts below the minimum supported version", async () => {
      const options = {
        manifest: { engines: { core: ">=0.2.0", sdk: "^0.1.0" } },
        files: { ...SOURCE, ...sdkFiles("0.3.0") },
      };
      await withPlugin(options, async (root) => {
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
        assert.deepEqual(
          warnings.filter((message) => message.includes("minimum supported version")),
          [],
        );
      });
    });

    it("prints the deprecation warning once when it builds a plugin with the old keys", async () => {
      const options = {
        manifest: { engines: { core: ">=0.2.0", sdk: ">=0.2.0" } },
        files: { ...SOURCE, ...sdkFiles("0.3.0") },
      };
      await withPlugin(options, async (root) => {
        const warnings: string[] = [];
        const log = {
          info: () => undefined,
          warn: (message: string) => {
            warnings.push(message);
          },
          error: () => undefined,
        };
        await packPlugin(root, {}, log);
        assert.deepEqual(warnings, [
          "engines.core and engines.sdk are deprecated; replace them with engines.abinest. " +
            "Hosts older than 0.3.0 cannot read engines.abinest",
        ]);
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

const KIB = 1024;

function oversized(maxBytes: number): Uint8Array {
  const bytes = new Uint8Array(maxBytes + 1);
  bytes.set(PNG_BYTES);
  return bytes;
}

interface Rejection extends FixtureOptions {
  title: string;
  setup?: (root: string) => Promise<void>;
  problem: RegExp;
}

const remove = (path: string) => (root: string) =>
  rm(join(root, path), { recursive: true, force: true });

const REJECTIONS: Rejection[] = [
  { title: "no name", manifest: { name: undefined }, problem: /name is missing/ },
  {
    title: "no description",
    manifest: { description: undefined },
    problem: /description is missing/,
  },
  { title: "no category", manifest: { category: undefined }, problem: /category is missing/ },
  {
    title: "a category outside the list",
    manifest: { category: "security" },
    problem: /category "security" is not one of/,
  },
  ...["^0.1.0", "*", ">=0.1.0", ">1.0.0 <0.5.0"].map((abinest) => ({
    title: `engines.abinest ${abinest}`,
    manifest: { engines: { abinest } },
    problem:
      /engines\.abinest .* is below the minimum supported version 0\.2\.0; use a range such as ">=0\.3\.0"/,
  })),
  {
    title: "engines.core ^0.1.0",
    manifest: { engines: { core: "^0.1.0", sdk: "^0.2.0" } },
    problem:
      /engines\.core "\^0\.1\.0" is below the minimum supported version 0\.2\.0; use a range such as ">=0\.2\.0"/,
  },
  { title: "no icon", setup: remove("icon.png"), problem: /icon\.png is missing/ },
  {
    title: "SVG named icon.png",
    files: { "icon.png": "<svg xmlns='http://www.w3.org/2000/svg'/>" },
    problem: /icon\.png is not a PNG file/,
  },
  {
    title: "an icon over 256 KiB",
    files: { "icon.png": oversized(256 * KIB) },
    problem: /icon\.png is larger than 256 KiB/,
  },
  {
    title: "a linked icon",
    setup: async (root) => {
      await rm(join(root, "icon.png"));
      await symlink(join(root, "screenshots/home.png"), join(root, "icon.png"));
    },
    problem: /icon\.png must be a regular file/,
  },
  {
    title: "no screenshots folder",
    setup: remove("screenshots"),
    problem: /screenshots\/ is missing/,
  },
  {
    title: "an empty screenshots folder",
    setup: async (root) => {
      await rm(join(root, "screenshots/home.png"));
      await writeFile(join(root, "screenshots/.DS_Store"), "");
    },
    problem: /screenshots\/ must hold 1 to 8 files, found 0/,
  },
  {
    title: "nine screenshots",
    files: Object.fromEntries(
      Array.from({ length: 8 }, (_, index) => [`screenshots/${index}.png`, PNG_BYTES]),
    ),
    problem: /screenshots\/ must hold 1 to 8 files, found 9/,
  },
  {
    title: "a file that is not an image",
    files: { "screenshots/notes.txt": "draft" },
    problem: /screenshots\/notes\.txt is not a \.png or \.webp file/,
  },
  {
    title: "a screenshot over 2 MiB",
    files: { "screenshots/home.png": oversized(2048 * KIB) },
    problem: /screenshots\/home\.png is larger than 2048 KiB/,
  },
  {
    title: "PNG content named .webp",
    files: { "screenshots/wide.webp": PNG_BYTES },
    problem: /screenshots\/wide\.webp is not a WebP file/,
  },
  {
    title: "a folder inside screenshots",
    files: { "screenshots/old.png/a.png": PNG_BYTES },
    problem: /screenshots\/old\.png must be a regular file/,
  },
];

describe("packPlugin listing checks", () => {
  it("accepts a complete listing and leaves the images out of the archive", async () => {
    await withPlugin(
      {
        files: { "screenshots/wide.webp": WEBP_BYTES, "screenshots/.DS_Store": "x" },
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

  const olderHosts = (range: string) =>
    `engines.abinest "${range}" admits hosts older than 0.3.0, which cannot read engines.abinest; use ">=0.3.0"`;

  const packWarnings = [
    {
      engines: { core: "^0.2.0", sdk: "^0.2.0" },
      warnings: ['engines.core "^0.2.0" has an upper bound, which hosts ignore; use ">=0.2.0"'],
    },
    { engines: { core: ">=0.2.0", sdk: "~0.3.1" }, warnings: [] },
    {
      engines: { abinest: "^0.4.0" },
      warnings: ['engines.abinest "^0.4.0" has an upper bound, which hosts ignore; use ">=0.4.0"'],
    },
    { engines: { abinest: ">=0.3.0" }, warnings: [] },
    { engines: { abinest: "^0.3.0 || >=1.0.0" }, warnings: [] },
    {
      engines: { abinest: "^0.2.0" },
      warnings: [
        'engines.abinest "^0.2.0" has an upper bound, which hosts ignore; use ">=0.3.0"',
        olderHosts("^0.2.0"),
      ],
    },
    { engines: { abinest: ">=0.2.0" }, warnings: [olderHosts(">=0.2.0")] },
    { engines: { core: ">=0.2.0", sdk: ">=0.2.0" }, warnings: [] },
  ];

  for (const { engines, warnings } of packWarnings) {
    it(`warns ${warnings.length} time(s) for ${JSON.stringify(engines)}`, async () => {
      await withPlugin({ manifest: { engines } }, async (root) => {
        const logged: string[] = [];
        const log = {
          info: () => undefined,
          warn: (message: string) => {
            logged.push(message);
          },
          error: () => undefined,
        };
        const { file } = await packPlugin(root, {}, log, noBuild);
        assert.deepEqual(logged, warnings);
        assert.equal(await exists(file), true);
        assert.equal(await exists(`${file}.sha256`), true);
      });
    });
  }

  for (const rejection of REJECTIONS) {
    it(`rejects ${rejection.title} before building`, async () => {
      await withPlugin(rejection, async (root) => {
        await rejection.setup?.(root);
        let built = false;
        await assert.rejects(
          () =>
            pack(root, {}, async () => {
              built = true;
            }),
          (error: unknown) =>
            error instanceof PluginBuildError && rejection.problem.test(error.message),
        );
        assert.equal(built, false);
        assert.equal(await exists(join(root, "out")), false);
      });
    });
  }

  it("names every problem in one message", async () => {
    await withPlugin({ manifest: { description: undefined } }, async (root) => {
      await remove("icon.png")(root);
      await remove("screenshots")(root);
      await assert.rejects(() => pack(root), {
        message: [
          "the plugin listing is incomplete:",
          "  - description is missing in plugin.json",
          "  - icon.png is missing",
          "  - screenshots/ is missing or not a directory",
        ].join("\n"),
      });
    });
  });
});
