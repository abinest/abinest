import assert from "node:assert/strict";
import {
  access,
  copyFile,
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  writeFile,
  rm,
} from "node:fs/promises";
import { builtinModules } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { buildPlugin, watchPlugin } from "../src/build.js";
import { type BundlerLogger } from "../src/log.js";

async function writeBundleFixture(pluginRoot: string): Promise<void> {
  await mkdir(join(pluginRoot, "src"), { recursive: true });
  await mkdir(join(pluginRoot, "node_modules/cjs-dep"), { recursive: true });
  await mkdir(join(pluginRoot, "node_modules/@abinest/plugin-sdk-server"), { recursive: true });
  await writeFile(
    join(pluginRoot, "plugin.json"),
    JSON.stringify({ id: "hello", version: "0.0.1", engines: { abinest: "^0.2.0" } }),
  );
  await writeFile(
    join(pluginRoot, "node_modules/cjs-dep/index.js"),
    `const path = require("node:path");
module.exports = () => "cjs-dep:" + (path.isAbsolute(__dirname) ? "dirname-ok" : "bad");
`,
  );
  await writeSdk(pluginRoot, "0.3.0");
  await writeFile(
    join(pluginRoot, "src/index.ts"),
    `import { definePlugin } from "@abinest/plugin-sdk-server";
import cjsDep from "cjs-dep";

export default definePlugin({ start: () => cjsDep() });
`,
  );
}

async function writeSdk(pluginRoot: string, version: string): Promise<void> {
  const dir = join(pluginRoot, "node_modules/@abinest/plugin-sdk-server");
  await mkdir(dir, { recursive: true });
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "@abinest/plugin-sdk-server", version, main: "index.js" }),
  );
  await writeFile(join(dir, "index.js"), `exports.definePlugin = (definition) => definition;\n`);
}

function recordingLogger(): BundlerLogger & { warnings: string[] } {
  const warnings: string[] = [];
  return {
    warnings,
    info: () => undefined,
    warn: (message) => {
      warnings.push(message);
    },
    error: () => undefined,
  };
}

/** Import specifiers left in a bundle that are not Node built-ins. */
function externalSpecifiers(js: string): string[] {
  const found = new Set<string>();
  for (const match of js.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
    const specifier = match[1];
    if (specifier && !specifier.startsWith("node:") && !builtinModules.includes(specifier)) {
      found.add(specifier);
    }
  }
  return [...found];
}

describe("buildPlugin", () => {
  it("emits dist/index.js for a valid plugin", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    try {
      await mkdir(join(pluginRoot, "src"), { recursive: true });
      await writeFile(
        join(pluginRoot, "plugin.json"),
        JSON.stringify({
          id: "hello",
          version: "0.0.1",
          engines: { abinest: "^0.2.0" },
        }),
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

  it("inlines npm packages so only Node built-ins stay imported", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    try {
      await writeBundleFixture(pluginRoot);
      await buildPlugin(pluginRoot);
      const js = await readFile(join(pluginRoot, "dist/index.js"), "utf8");
      assert.deepEqual(externalSpecifiers(js), []);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("runs the bundle alone in a directory without node_modules", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    const isolated = await mkdtemp(join(tmpdir(), "isolated-"));
    try {
      await writeBundleFixture(pluginRoot);
      await buildPlugin(pluginRoot);
      const target = join(isolated, "index.js");
      await copyFile(join(pluginRoot, "dist/index.js"), target);
      const mod: { default: { start: () => string } } = await import(pathToFileURL(target).href);
      assert.equal(mod.default.start(), "cjs-dep:dirname-ok");
    } finally {
      await rm(parent, { recursive: true, force: true });
      await rm(isolated, { recursive: true, force: true });
    }
  });

  it("emits an external source map referenced by the bundle", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    try {
      await writeBundleFixture(pluginRoot);
      await buildPlugin(pluginRoot);
      const js = await readFile(join(pluginRoot, "dist/index.js"), "utf8");
      assert.match(js.trimEnd(), /\/\/# sourceMappingURL=index\.js\.map$/);
      await access(join(pluginRoot, "dist/index.js.map"));
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("builds when the folder name differs from the manifest id", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello-plugin");
    try {
      await mkdir(join(pluginRoot, "src"), { recursive: true });
      await writeFile(
        join(pluginRoot, "plugin.json"),
        JSON.stringify({
          id: "hello",
          version: "0.0.1",
          engines: { abinest: "^0.2.0" },
        }),
      );
      await writeFile(join(pluginRoot, "src/index.ts"), `export default { start() {} };\n`);
      await buildPlugin(pluginRoot);
      await access(join(pluginRoot, "dist/index.js"));
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});

describe("engines check", () => {
  type Engines = { abinest: string } | { core: string; sdk: string };

  async function withFixture(
    setup: { sdk: string | null; engines?: Engines; importSdk?: boolean },
    run: (pluginRoot: string) => Promise<void>,
  ): Promise<void> {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    try {
      await mkdir(join(pluginRoot, "src"), { recursive: true });
      await writeFile(
        join(pluginRoot, "plugin.json"),
        JSON.stringify({
          id: "hello",
          version: "0.0.1",
          engines: setup.engines ?? { abinest: "^0.2.0" },
        }),
      );
      if (setup.sdk !== null) {
        await writeSdk(pluginRoot, setup.sdk);
      }
      await writeFile(
        join(pluginRoot, "src/index.ts"),
        setup.importSdk === false
          ? "export default { start() {} };\n"
          : `import { definePlugin } from "@abinest/plugin-sdk-server";\nexport default definePlugin({ start() {} });\n`,
      );
      await run(pluginRoot);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  }

  const accepted: { title: string; sdk: string; engines: Engines }[] = [
    {
      title: "the resolved SDK is newer than the lower bound of engines.abinest",
      sdk: "0.3.0",
      engines: { abinest: "^0.2.0" },
    },
    {
      title: "a prerelease SDK reaches the lower bound by its release part",
      sdk: "0.3.0-rc.1",
      engines: { abinest: ">=0.3.0" },
    },
    {
      title: "only the deprecated engines.sdk is newer than the resolved SDK",
      sdk: "0.3.0",
      engines: { core: "^0.2.0", sdk: ">=99.0.0" },
    },
  ];

  for (const { title, sdk, engines } of accepted) {
    it(`builds when ${title}`, async () => {
      await withFixture({ sdk, engines }, async (pluginRoot) => {
        await buildPlugin(pluginRoot);
        await access(join(pluginRoot, "dist/index.js"));
      });
    });
  }

  const rejected: { title: string; sdk: string; engines: Engines; message: string }[] = [
    {
      title: "the resolved SDK is older than the lower bound of engines.abinest",
      sdk: "0.2.0",
      engines: { abinest: ">=0.3.0" },
      message:
        "engines.abinest >=0.3.0 needs @abinest/plugin-sdk-server 0.3.0 or newer, resolved 0.2.0",
    },
    {
      title: "the resolved SDK is older than the lower bound of engines.core",
      sdk: "0.2.0",
      engines: { core: ">=0.3.0", sdk: "^0.2.0" },
      message:
        "engines.core >=0.3.0 needs @abinest/plugin-sdk-server 0.3.0 or newer, resolved 0.2.0",
    },
    {
      title: "a workspace-linked SDK reports 0.0.0",
      sdk: "0.0.0",
      engines: { abinest: "^0.2.0" },
      message:
        "engines.abinest ^0.2.0 needs @abinest/plugin-sdk-server 0.2.0 or newer, resolved 0.0.0",
    },
  ];

  for (const { title, sdk, engines, message } of rejected) {
    it(`fails before writing dist when ${title}`, async () => {
      await withFixture({ sdk, engines }, async (pluginRoot) => {
        await assert.rejects(() => buildPlugin(pluginRoot), { name: "PluginBuildError", message });
        await assert.rejects(() => access(join(pluginRoot, "dist")));
      });
    });
  }

  it("watch rejects an SDK older than the lower bound before watching", async () => {
    await withFixture({ sdk: "0.2.0", engines: { abinest: ">=0.3.0" } }, async (pluginRoot) => {
      await assert.rejects(() => watchPlugin(pluginRoot), /engines\.abinest >=0\.3\.0/);
      await assert.rejects(() => access(join(pluginRoot, "dist")));
    });
  });

  it("warns and builds when the SDK cannot be resolved", async () => {
    await withFixture({ sdk: null, importSdk: false }, async (pluginRoot) => {
      const log = recordingLogger();
      await buildPlugin(pluginRoot, log);
      await access(join(pluginRoot, "dist/index.js"));
      assert.equal(log.warnings.length, 1);
      assert.match(log.warnings[0] ?? "", /cannot resolve @abinest\/plugin-sdk-server/);
    });
  });

  const deprecation =
    "engines.core and engines.sdk are deprecated; replace them with engines.abinest. " +
    "Hosts older than 0.3.0 cannot read engines.abinest";

  it("warns once about the deprecated keys and still builds", async () => {
    await withFixture(
      { sdk: "0.3.0", engines: { core: "^0.2.0", sdk: "^0.2.0" } },
      async (pluginRoot) => {
        const log = recordingLogger();
        await buildPlugin(pluginRoot, log);
        await access(join(pluginRoot, "dist/index.js"));
        assert.deepEqual(log.warnings, [deprecation]);
      },
    );
  });

  it("watch warns once about the deprecated keys", async () => {
    await withFixture(
      { sdk: "0.3.0", engines: { core: "^0.2.0", sdk: "^0.2.0" } },
      async (pluginRoot) => {
        const log = recordingLogger();
        const watcher = await watchPlugin(pluginRoot, log);
        try {
          await waitForFileMatch(join(pluginRoot, "dist/index.js"), /start/);
          assert.deepEqual(log.warnings, [deprecation]);
        } finally {
          await watcher.dispose();
        }
      },
    );
  });

  it("does not warn about engines.abinest", async () => {
    await withFixture({ sdk: "0.3.0", engines: { abinest: ">=0.3.0" } }, async (pluginRoot) => {
      const log = recordingLogger();
      await buildPlugin(pluginRoot, log);
      assert.deepEqual(log.warnings, []);
    });
  });

  const belowMinimum: { engines: Engines; named: string | null }[] = [
    { engines: { abinest: "^0.1.0" }, named: "engines.abinest ^0.1.0" },
    { engines: { abinest: "*" }, named: "engines.abinest *" },
    { engines: { core: "^0.1.0", sdk: "^0.2.0" }, named: "engines.core ^0.1.0" },
    { engines: { core: ">=0.2.0", sdk: "*" }, named: null },
  ];

  for (const { engines, named } of belowMinimum) {
    const verb = named === null ? "does not warn" : "warns";
    it(`${verb} about the minimum supported version for ${JSON.stringify(engines)}`, async () => {
      await withFixture({ sdk: "0.3.0", engines }, async (pluginRoot) => {
        const log = recordingLogger();
        await buildPlugin(pluginRoot, log);
        await access(join(pluginRoot, "dist/index.js"));
        assert.deepEqual(
          log.warnings.filter((message) => message.includes("minimum supported version")),
          named === null
            ? []
            : [
                `${named} is below the minimum supported version 0.2.0; the host will not start this plugin`,
              ],
        );
      });
    });
  }
});

describe("Prisma independence", () => {
  it("buildPlugin ignores prisma/schema.prisma and writes dist/index.js", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    try {
      await writeBundleFixture(pluginRoot);
      await mkdir(join(pluginRoot, "prisma"), { recursive: true });
      await writeFile(join(pluginRoot, "prisma/schema.prisma"), "this is not a valid schema\n");
      await buildPlugin(pluginRoot);
      await access(join(pluginRoot, "dist/index.js"));
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("watchPlugin ignores prisma/schema.prisma and writes dist/index.js", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    let context: Awaited<ReturnType<typeof watchPlugin>> | undefined;
    try {
      await writeBundleFixture(pluginRoot);
      await mkdir(join(pluginRoot, "prisma"), { recursive: true });
      await writeFile(join(pluginRoot, "prisma/schema.prisma"), "this is not a valid schema\n");
      context = await watchPlugin(pluginRoot);
      // esbuild's watch() resolves before the first build has written its output.
      await waitForFileMatch(join(pluginRoot, "dist/index.js"), /cjs-dep:/);
    } finally {
      await context?.dispose();
      await rm(parent, { recursive: true, force: true });
    }
  });
});

describe("watchPlugin", () => {
  it("rebuilds dist/index.js when src changes and stays watching", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    let context: Awaited<ReturnType<typeof watchPlugin>> | undefined;
    try {
      await mkdir(join(pluginRoot, "src"), { recursive: true });
      await writeFile(
        join(pluginRoot, "plugin.json"),
        JSON.stringify({
          id: "hello",
          version: "0.0.1",
          engines: { abinest: "^0.2.0" },
        }),
      );
      await writeFile(
        join(pluginRoot, "src/index.ts"),
        `export default { start() { return { v: 1 }; } };\n`,
      );
      const captured = captureLog();
      context = await watchPlugin(pluginRoot, captured.log);
      await waitForFileMatch(join(pluginRoot, "dist/index.js"), /v:\s*1/);
      await waitForLog(() =>
        captured.messages.some((line) => line.includes("built dist/index.js")),
      );
      assert.match(captured.messages.join("\n"), /watching plugin/);
      assert.match(captured.messages.join("\n"), /"pluginId":"hello"/);
      assert.match(captured.messages.join("\n"), /"src":"src\/index.ts"/);
      assert.match(captured.messages.join("\n"), /"out":"dist\/index.js"/);
      await writeFile(
        join(pluginRoot, "src/index.ts"),
        `export default { start() { return { v: 2 }; } };\n`,
      );
      await waitForFileMatch(join(pluginRoot, "dist/index.js"), /v:\s*2/);
      await waitForLog(() =>
        captured.messages.some((line) => line.includes("rebuilt dist/index.js")),
      );
      assert.deepEqual(await readdir(parent), ["hello"]);
      assert.equal(typeof context.dispose, "function");
    } finally {
      await context?.dispose();
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("inlines npm packages in the first watch build", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    let context: Awaited<ReturnType<typeof watchPlugin>> | undefined;
    try {
      await writeBundleFixture(pluginRoot);
      context = await watchPlugin(pluginRoot);
      await waitForFileMatch(join(pluginRoot, "dist/index.js"), /cjs-dep:/);
      const js = await readFile(join(pluginRoot, "dist/index.js"), "utf8");
      assert.deepEqual(externalSpecifiers(js), []);
    } finally {
      await context?.dispose();
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("watches when the folder name differs from the manifest id", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello-plugin");
    let context: Awaited<ReturnType<typeof watchPlugin>> | undefined;
    try {
      await mkdir(join(pluginRoot, "src"), { recursive: true });
      await writeFile(
        join(pluginRoot, "plugin.json"),
        JSON.stringify({
          id: "hello",
          version: "0.0.1",
          engines: { abinest: "^0.2.0" },
        }),
      );
      await writeFile(join(pluginRoot, "src/index.ts"), `export default { start() {} };\n`);
      context = await watchPlugin(pluginRoot);
      await waitForFileMatch(join(pluginRoot, "dist/index.js"), /start/);
    } finally {
      await context?.dispose();
      await rm(parent, { recursive: true, force: true });
    }
  });
});

function captureLog(): {
  log: {
    info(message: string, fields?: Record<string, unknown>): void;
    warn(message: string, fields?: Record<string, unknown>): void;
    error(message: string, fields?: Record<string, unknown>): void;
  };
  messages: string[];
} {
  const messages: string[] = [];
  const push = (message: string, fields?: Record<string, unknown>): void => {
    messages.push(fields ? `${message} ${JSON.stringify(fields)}` : message);
  };
  return {
    messages,
    log: {
      info: push,
      warn: push,
      error: push,
    },
  };
}

async function waitForLog(predicate: () => boolean, timeoutMs = 8000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  }
  throw new Error("timed out waiting for watch log");
}

async function waitForFileMatch(path: string, pattern: RegExp, timeoutMs = 8000): Promise<void> {
  const started = Date.now();
  let lastError: unknown;
  while (Date.now() - started < timeoutMs) {
    try {
      const text = await readFile(path, "utf8");
      if (pattern.test(text)) {
        return;
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  }
  throw lastError instanceof Error ? lastError : new Error(`timed out waiting for ${path}`);
}

async function panelFixture(
  options: { ui?: boolean; withUiSource?: boolean; extraUiSource?: string } = {},
): Promise<{ parent: string; root: string }> {
  // Inside the package so `vue` resolves from its node_modules, like a plugin's own install.
  const parent = await mkdtemp(join(__dirname, "..", ".fixture-"));
  const root = join(parent, "hello");
  await mkdir(join(root, "src"), { recursive: true });
  await writeFile(
    join(root, "plugin.json"),
    JSON.stringify({
      id: "hello",
      version: "0.0.1",
      engines: { abinest: "^0.2.0" },
      ...(options.ui === false ? {} : { ui: true }),
    }),
  );
  await writeFile(join(root, "src/index.ts"), `export default { async start() { return; } };\n`);
  if (options.withUiSource !== false) {
    await writeFile(
      join(root, "src/Btn.vue"),
      `<script setup lang="ts">\nimport { ref } from "vue";\nconst n = ref(0);\n</script>\n<template><button class="b" @click="n++">{{ n }}</button></template>\n<style scoped>.b { color: red; }</style>\n`,
    );
    await writeFile(
      join(root, "src/ui.ts"),
      `import Btn from "./Btn.vue";\n${options.extraUiSource ?? ""}export default { setup(ctx: { slots: { register(s: string, c: unknown): void } }) { ctx.slots.register("room.header.actions", Btn); } };\n`,
    );
  }
  return { parent, root };
}

describe("buildPlugin panel entry", () => {
  it("emits ui.js and ui.css without bundling Vue", async () => {
    const { parent, root } = await panelFixture();
    try {
      await buildPlugin(root);
      const js = await readFile(join(root, "dist/ui.js"), "utf8");
      const css = await readFile(join(root, "dist/ui.css"), "utf8");
      assert.match(js, /__ABINEST__/);
      assert.doesNotMatch(js, /v-fgt|baseCreateRenderer/);
      assert.ok(js.length < 4000, `ui.js is ${js.length} bytes`);
      assert.match(css, /\.b\[data-v-/);
      await readFile(join(root, "dist/index.js"), "utf8");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("removes a stale ui.css when the entry has no styles", async () => {
    const { parent, root } = await panelFixture({ withUiSource: false });
    try {
      await mkdir(join(root, "dist"), { recursive: true });
      await writeFile(join(root, "dist/ui.css"), ".stale{}");
      await writeFile(join(root, "src/ui.ts"), `export default { setup() {} };\n`);
      await buildPlugin(root);
      assert.deepEqual((await readdir(join(root, "dist"))).sort(), [
        "index.js",
        "index.js.map",
        "ui.js",
      ]);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("fails when src/ui.ts is missing", async () => {
    const { parent, root } = await panelFixture({ withUiSource: false });
    try {
      await assert.rejects(() => buildPlugin(root), /src\/ui\.ts/);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("writes no ui.js when ui is omitted", async () => {
    const { parent, root } = await panelFixture({ ui: false });
    try {
      await buildPlugin(root);
      const files = await readdir(join(root, "dist"));
      assert.equal(files.includes("ui.js"), false);
      assert.equal(files.includes("ui.css"), false);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("fails on a private @vue import", async () => {
    const { parent, root } = await panelFixture({
      extraUiSource: `import { ref } from "@vue/reactivity";\nref(0);\n`,
    });
    try {
      await assert.rejects(() => buildPlugin(root), /@vue\/reactivity/);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});

describe("watchPlugin panel entry", () => {
  it("rewrites ui.js when a .vue file changes", async () => {
    const { parent, root } = await panelFixture();
    let watcher: Awaited<ReturnType<typeof watchPlugin>> | undefined;
    try {
      watcher = await watchPlugin(root);
      const read = async (): Promise<string> => readFile(join(root, "dist/ui.js"), "utf8");
      const until = async (check: (js: string) => boolean): Promise<void> => {
        for (let i = 0; i < 100; i += 1) {
          try {
            if (check(await read())) {
              return;
            }
          } catch {
            // not written yet
          }
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        throw new Error("ui.js did not reach the expected state");
      };
      await until((js) => js.includes("__ABINEST__"));
      const file = join(root, "src/Btn.vue");
      await writeFile(file, (await readFile(file, "utf8")).replace("{{ n }}", "count {{ n }}"));
      await until((js) => js.includes("count "));
    } finally {
      await watcher?.dispose();
      await rm(parent, { recursive: true, force: true });
    }
  });
});
