import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import {
  buildPlugin,
  generatePrismaIfPresent,
  PLUGIN_BUNDLE_EXTERNALS,
  PluginBuildError,
  watchPlugin,
} from "./build.js";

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

  it("externalizes the plugin SDK and Prisma adapter packages", () => {
    assert.deepEqual(PLUGIN_BUNDLE_EXTERNALS, [
      "@abinest/plugin-sdk-server",
      "@prisma/adapter-pg",
      "@prisma/client",
      "@prisma/client/*",
      "pg",
    ]);
  });

  it("does not bundle nested @prisma/client runtime paths into the ESM output", async () => {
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
        `import * as runtime from "@prisma/client/runtime/client";
export default {
  async start() {
    void runtime;
    await import("@prisma/client/runtime/query_compiler_fast_bg.postgresql.mjs");
  },
};
`,
      );
      await buildPlugin(pluginRoot, undefined, async () => {
        return;
      });
      const js = await readFile(join(pluginRoot, "dist/index.js"), "utf8");
      assert.match(js, /@prisma\/client\/runtime\/client/);
      assert.match(js, /query_compiler_fast_bg\.postgresql/);
      assert.doesNotMatch(js, /Dynamic require of/);
      assert.doesNotMatch(js, /node_modules\/@prisma/);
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

describe("generatePrismaIfPresent", () => {
  it("skips generate when prisma/schema.prisma is absent", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    const ran: string[][] = [];
    try {
      await mkdir(pluginRoot, { recursive: true });
      const generated = await generatePrismaIfPresent(pluginRoot, async (args) => {
        ran.push(args);
      });
      assert.equal(generated, false);
      assert.deepEqual(ran, []);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("runs prisma generate when prisma/schema.prisma exists", async () => {
    const parent = await mkdtemp(join(tmpdir(), "plugins-"));
    const pluginRoot = join(parent, "hello");
    const ran: { args: string[]; cwd: string }[] = [];
    try {
      await mkdir(join(pluginRoot, "prisma"), { recursive: true });
      await writeFile(
        join(pluginRoot, "prisma/schema.prisma"),
        'datasource db { provider = "postgresql" }\n',
      );
      const generated = await generatePrismaIfPresent(pluginRoot, async (args, cwd) => {
        ran.push({ args, cwd });
      });
      assert.equal(generated, true);
      assert.deepEqual(ran, [
        { args: ["generate", "--config", "prisma.config.ts"], cwd: pluginRoot },
      ]);
    } finally {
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
        JSON.stringify({ id: "hello", version: "0.0.1" }),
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
      await assert.rejects(() => watchPlugin(pluginRoot), PluginBuildError);
      await assert.rejects(() => readFile(join(pluginRoot, "dist/index.js")));
    } finally {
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
