import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";

import {
  applyRegions,
  createTokenReplacer,
  deriveNames,
  readTemplateManifest,
  renderTemplate,
  TemplateRenderError,
  validatePersona,
} from "../src/template-render.js";

const TOKENS = {
  id: "plugin-template",
  schema: "p_plugin_template",
  pascal: "PluginTemplate",
  camel: "pluginTemplate",
  persona: "Plugin Template",
};

const TEMPLATE_JSON = {
  formatVersion: 1,
  tokens: TOKENS,
  templateOnly: ["template.json", "README.md"],
  rename: { "README.plugin.md": "README.md" },
  features: {
    storage: {
      paths: ["prisma", "src/db.ts"],
      dependencies: ["@prisma/client"],
      devDependencies: ["prisma"],
      scripts: { "db:generate": null, test: "node --test" },
    },
    openspec: { paths: ["openspec"] },
  },
};

async function writeFiles(root: string, files: Record<string, string | Buffer>): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

async function fixture(): Promise<{ root: string; source: string; out: string }> {
  const root = await mkdtemp(join(tmpdir(), "abinest-render-"));
  const source = join(root, "source");
  await writeFiles(source, {
    "template.json": JSON.stringify(TEMPLATE_JSON),
    "README.md": "# about the template\n",
    "README.plugin.md": "# plugin-template\n",
    "plugin.json": JSON.stringify({
      id: "plugin-template",
      version: "9.9.9",
      persona: { name: "Plugin Template" },
      storage: true,
      ui: true,
    }),
    "package.json": JSON.stringify({
      name: "plugin-template",
      version: "9.9.9",
      scripts: { "db:generate": "prisma generate", test: "prisma generate && node --test" },
      dependencies: { "@prisma/client": "^7", zod: "^4" },
      devDependencies: { prisma: "^7" },
    }),
    "prisma/schema.prisma": 'schemas = ["p_plugin_template"]\n',
    "openspec/config.yaml": "schema: spec-driven\n",
    "src/db.ts": "export const createPluginTemplatePrisma = 1;\n",
    "src/pluginTemplate-notes.txt": "pluginTemplate\n",
    "src/plugin.ts": [
      "export const name = 'plugin-template';",
      "",
      "// #region storage",
      "export const store = 'p_plugin_template';",
      "// #endregion storage",
      "",
      "export const persona = 'Plugin Template';",
      "",
    ].join("\n"),
    "logo.bin": Buffer.from([0x70, 0x6c, 0x75, 0x67, 0x69, 0x6e, 0x2d, 0x00, 0xff]),
  });
  return { root, source, out: join(root, "out") };
}

describe("readTemplateManifest", () => {
  it("fails when template.json is missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "abinest-render-"));
    await assert.rejects(readTemplateManifest(dir), /no template\.json/);
    await rm(dir, { recursive: true });
  });

  it("fails when template.json is not valid JSON", async () => {
    const dir = await mkdtemp(join(tmpdir(), "abinest-render-"));
    await writeFile(join(dir, "template.json"), "{nope");
    await assert.rejects(readTemplateManifest(dir), /not valid JSON/);
    await rm(dir, { recursive: true });
  });

  it("rejects a newer formatVersion with an upgrade hint", async () => {
    const dir = await mkdtemp(join(tmpdir(), "abinest-render-"));
    await writeFile(
      join(dir, "template.json"),
      JSON.stringify({ ...TEMPLATE_JSON, formatVersion: 2 }),
    );
    await assert.rejects(readTemplateManifest(dir), /update @abinest\/cli or pass an older --ref/);
    await rm(dir, { recursive: true });
  });

  it("ignores unknown keys", async () => {
    const dir = await mkdtemp(join(tmpdir(), "abinest-render-"));
    await writeFile(join(dir, "template.json"), JSON.stringify({ ...TEMPLATE_JSON, later: true }));
    const manifest = await readTemplateManifest(dir);
    assert.equal(manifest.tokens.id, "plugin-template");
    await rm(dir, { recursive: true });
  });
});

describe("deriveNames and token replacement", () => {
  it("derives the names for poll-plugin", () => {
    assert.deepEqual(deriveNames("poll-plugin"), {
      id: "poll-plugin",
      schema: "p_poll_plugin",
      pascal: "PollPlugin",
      camel: "pollPlugin",
      persona: "Poll Plugin",
    });
  });

  it("replaces the longest token first in a single pass", () => {
    const replace = createTokenReplacer(TOKENS, deriveNames("poll-plugin", "Poll"));
    assert.equal(
      replace("p_plugin_template plugin-template Plugin Template PluginTemplate pluginTemplate"),
      "p_poll_plugin poll-plugin Poll PollPlugin pollPlugin",
    );
  });

  it("does not re-replace text produced by a replacement", () => {
    const replace = createTokenReplacer(TOKENS, deriveNames("a-b", "PluginTemplate"));
    assert.equal(replace("Plugin Template"), "PluginTemplate");
  });

  it("validates the persona name", () => {
    assert.equal(validatePersona("Poll"), undefined);
    assert.match(validatePersona("") ?? "", /1 to 120/);
    assert.match(validatePersona("a".repeat(121)) ?? "", /1 to 120/);
    for (const bad of ['a"b', "a'b", "a`b", "a\\b", "a$b", "a\nb"]) {
      assert.match(validatePersona(bad) ?? "", /must not contain/);
    }
  });
});

describe("applyRegions", () => {
  const on = new Map([["storage", true]]);
  const off = new Map([["storage", false]]);

  const styles: [string, string, string][] = [
    ["//", "// #region storage", "// #endregion storage"],
    ["#", "# #region storage", "# #endregion storage"],
    ["--", "-- #region storage", "-- #endregion storage"],
    ["html", "<!-- #region storage -->", "<!-- #endregion storage -->"],
    ["block", "/* #region storage */", "/* #endregion storage */"],
  ];

  for (const [label, start, end] of styles) {
    it(`handles ${label} markers`, () => {
      const text = `a\n${start}\nb\n${end}\nc\n`;
      assert.equal(applyRegions(text, on), "a\nb\nc\n");
      assert.equal(applyRegions(text, off), "a\nc\n");
    });
  }

  it("collapses the blank line a removed block leaves behind", () => {
    const text = "a\n\n// #region storage\nb\n// #endregion storage\n\nc\n";
    assert.equal(applyRegions(text, off), "a\n\nc\n");
  });

  it("keeps a single trailing newline when a block ends the file", () => {
    const text = "a\n\n# #region storage\nb\n# #endregion storage\n";
    assert.equal(applyRegions(text, off), "a\n");
  });

  it("fails on unbalanced, nested and unknown regions", () => {
    assert.throws(() => applyRegions("// #endregion storage\n", on), TemplateRenderError);
    assert.throws(() => applyRegions("// #region storage\na\n", on), /unterminated/);
    assert.throws(() => applyRegions("// #region storage\n// #region storage\n", on), /nested/);
    assert.throws(
      () => applyRegions("// #region other\n// #endregion other\n", on),
      /unknown region/,
    );
  });
});

describe("renderTemplate", () => {
  it("renders with storage on", async () => {
    const { root, source, out } = await fixture();
    await renderTemplate(source, out, {
      id: "poll-plugin",
      persona: "Poll",
      storage: true,
      openspec: false,
    });

    assert.equal(await exists(join(out, "template.json")), false);
    assert.equal(await readFile(join(out, "README.md"), "utf8"), "# poll-plugin\n");
    assert.equal(await exists(join(out, "README.plugin.md")), false);
    assert.equal(
      await readFile(join(out, "prisma/schema.prisma"), "utf8"),
      'schemas = ["p_poll_plugin"]\n',
    );
    assert.equal(await readFile(join(out, "src/pollPlugin-notes.txt"), "utf8"), "pollPlugin\n");
    assert.equal(
      await readFile(join(out, "src/plugin.ts"), "utf8"),
      "export const name = 'poll-plugin';\n\nexport const store = 'p_poll_plugin';\n\nexport const persona = 'Poll';\n",
    );
    const plugin = JSON.parse(await readFile(join(out, "plugin.json"), "utf8")) as Record<
      string,
      unknown
    >;
    assert.deepEqual(plugin, {
      id: "poll-plugin",
      version: "0.1.0",
      persona: { name: "Poll" },
      storage: true,
      ui: true,
    });
    const pkg = JSON.parse(await readFile(join(out, "package.json"), "utf8")) as {
      name: string;
      version: string;
      dependencies: Record<string, string>;
    };
    assert.equal(pkg.name, "poll-plugin");
    assert.equal(pkg.version, "0.1.0");
    assert.ok(pkg.dependencies["@prisma/client"]);
    await rm(root, { recursive: true });
  });

  it("renders with storage off", async () => {
    const { root, source, out } = await fixture();
    await renderTemplate(source, out, {
      id: "poll-plugin",
      persona: "Poll Plugin",
      storage: false,
      openspec: false,
    });

    assert.equal(await exists(join(out, "prisma")), false);
    assert.equal(await exists(join(out, "src/db.ts")), false);
    assert.equal(
      await readFile(join(out, "src/plugin.ts"), "utf8"),
      "export const name = 'poll-plugin';\n\nexport const persona = 'Poll Plugin';\n",
    );
    const pkg = JSON.parse(await readFile(join(out, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    assert.deepEqual(pkg.dependencies, { zod: "^4" });
    assert.deepEqual(pkg.devDependencies, {});
    assert.deepEqual(pkg.scripts, { test: "node --test" });
    const plugin = JSON.parse(await readFile(join(out, "plugin.json"), "utf8")) as {
      storage: boolean;
    };
    assert.equal(plugin.storage, false);
    await rm(root, { recursive: true });
  });

  it("keeps openspec/config.yaml only when OpenSpec is chosen", async () => {
    const { root, source, out } = await fixture();
    await renderTemplate(source, join(out, "on"), {
      id: "poll-plugin",
      persona: "Poll",
      storage: true,
      openspec: true,
    });
    await renderTemplate(source, join(out, "off"), {
      id: "poll-plugin",
      persona: "Poll",
      storage: true,
      openspec: false,
    });
    assert.equal(
      await readFile(join(out, "on/openspec/config.yaml"), "utf8"),
      "schema: spec-driven\n",
    );
    assert.equal(await exists(join(out, "off/openspec")), false);
    await rm(root, { recursive: true });
  });

  it("leaves binary files untouched", async () => {
    const { root, source, out } = await fixture();
    await renderTemplate(source, out, {
      id: "poll-plugin",
      persona: "Poll",
      storage: true,
      openspec: false,
    });
    assert.deepEqual(
      await readFile(join(out, "logo.bin")),
      Buffer.from([0x70, 0x6c, 0x75, 0x67, 0x69, 0x6e, 0x2d, 0x00, 0xff]),
    );
    await rm(root, { recursive: true });
  });

  it("renames files and folders whose names hold a token", async () => {
    const { root, source, out } = await fixture();
    await writeFiles(source, { "src/plugin-template/index.ts": "export {};\n" });
    await renderTemplate(source, out, {
      id: "poll-plugin",
      persona: "Poll",
      storage: true,
      openspec: false,
    });
    assert.equal(await exists(join(out, "src/poll-plugin/index.ts")), true);
    assert.equal(await exists(join(out, "src/plugin-template")), false);
    await rm(root, { recursive: true });
  });

  it("leaves no template token in the output", async () => {
    const { root, source, out } = await fixture();
    for (const storage of [true, false]) {
      const target = join(out, String(storage));
      await renderTemplate(source, target, {
        id: "poll-plugin",
        persona: "Poll",
        storage,
        openspec: false,
      });
      for (const file of ["README.md", "plugin.json", "package.json", "src/plugin.ts"]) {
        const text = await readFile(join(target, file), "utf8");
        assert.doesNotMatch(
          text,
          /plugin-template|p_plugin_template|PluginTemplate|pluginTemplate|Plugin Template/,
        );
        assert.doesNotMatch(text, /#(end)?region/);
      }
    }
    await rm(root, { recursive: true });
  });

  it("rejects a persona that would break the generated code", async () => {
    const { root, source, out } = await fixture();
    await assert.rejects(
      renderTemplate(source, out, {
        id: "poll-plugin",
        persona: "a`b",
        storage: true,
        openspec: false,
      }),
      /persona name must not contain/,
    );
    await rm(root, { recursive: true });
  });

  it("rejects template paths that escape the template", async () => {
    const { root, source, out } = await fixture();
    await writeFile(
      join(source, "template.json"),
      JSON.stringify({ ...TEMPLATE_JSON, templateOnly: ["../outside"] }),
    );
    await assert.rejects(
      renderTemplate(source, out, {
        id: "poll-plugin",
        persona: "Poll",
        storage: true,
        openspec: false,
      }),
      /escapes the template/,
    );
    await rm(root, { recursive: true });
  });
});
