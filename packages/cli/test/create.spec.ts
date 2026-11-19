import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { ABINEST_USAGE, runAbinest } from "../src/cli.js";
import { CREATE_USAGE, parseCreateArgs, runCreate, type CreateIo } from "../src/create.js";
import { type CreateUi } from "../src/ui.js";

const TEMPLATE_JSON = {
  formatVersion: 1,
  tokens: {
    id: "plugin-template",
    schema: "p_plugin_template",
    pascal: "PluginTemplate",
    camel: "pluginTemplate",
    persona: "Plugin Template",
  },
  templateOnly: ["template.json"],
  features: {
    storage: {
      paths: ["prisma"],
      dependencies: ["@prisma/client"],
      scripts: { "db:generate": null },
    },
  },
};

async function writeTemplate(dir: string): Promise<void> {
  await mkdir(join(dir, "prisma"), { recursive: true });
  await writeFile(join(dir, "template.json"), JSON.stringify(TEMPLATE_JSON));
  await writeFile(join(dir, "prisma/schema.prisma"), "p_plugin_template\n");
  await writeFile(
    join(dir, "plugin.json"),
    JSON.stringify({ id: "plugin-template", version: "1.0.0", persona: { name: "x" } }),
  );
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      name: "plugin-template",
      version: "1.0.0",
      scripts: { "db:generate": "prisma generate" },
      dependencies: { "@prisma/client": "^7" },
    }),
  );
}

interface Harness {
  io: CreateIo;
  events: string[];
  stderr: string[];
  spawned: { command: string; args: string[]; cwd: string }[];
  fetched: string[];
}

interface Answers {
  persona?: string | null;
  storage?: boolean | null;
  openspec?: boolean | null;
}

function harness(
  answers: Answers = {},
  overrides: Partial<CreateIo> = {},
  writeFixture: (dir: string) => Promise<void> = writeTemplate,
): Harness {
  const events: string[] = [];
  const stderr: string[] = [];
  const spawned: Harness["spawned"] = [];
  const fetched: string[] = [];
  let confirms = 0;
  const ui: CreateUi = {
    intro: () => {
      events.push("intro");
    },
    text: (options) => {
      events.push("text");
      return Promise.resolve(
        answers.persona === undefined ? options.defaultValue : answers.persona,
      );
    },
    confirm: () => {
      events.push("confirm");
      confirms += 1;
      const answer = confirms === 1 ? answers.storage : answers.openspec;
      return Promise.resolve(answer === undefined ? false : answer);
    },
    spinner: () => ({
      start: (message) => events.push(`spinner:start:${message}`),
      stop: (message) => events.push(`spinner:stop:${message}`),
      fail: (message) => events.push(`spinner:fail:${message}`),
    }),
    warn: (message) => events.push(`warn:${message}`),
    cancel: (message) => events.push(`cancel:${message}`),
    outro: (message) => events.push(`outro:${message}`),
  };
  const io: CreateIo = {
    ui,
    isTTY: true,
    fetchTemplate: async (ref, dest) => {
      fetched.push(ref);
      await writeFixture(dest);
    },
    spawn: (command, args, cwd) => {
      events.push(`spawn:${command}`);
      spawned.push({ command, args, cwd });
      return Promise.resolve(0);
    },
    stderr: { write: (chunk) => stderr.push(chunk) },
    ...overrides,
  };
  return { io, events, stderr, spawned, fetched };
}

async function workdir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "abinest-create-"));
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

describe("parseCreateArgs", () => {
  it("parses the id and options", () => {
    assert.deepEqual(parseCreateArgs(["poll-plugin"]), {
      id: "poll-plugin",
      dir: undefined,
      ref: "main",
    });
    assert.deepEqual(parseCreateArgs(["poll-plugin", "--dir", "x/y", "--ref", "v1"]), {
      id: "poll-plugin",
      dir: "x/y",
      ref: "v1",
    });
  });

  it("rejects missing id, options without value and unknown options", () => {
    assert.equal(parseCreateArgs([]), null);
    assert.equal(parseCreateArgs(["a", "--dir"]), null);
    assert.equal(parseCreateArgs(["a", "--ref", "--dir"]), null);
    assert.equal(parseCreateArgs(["a", "--yes"]), null);
    assert.equal(parseCreateArgs(["a", "b"]), null);
  });

  it("accepts a dot and rejects a dot with --dir", () => {
    assert.deepEqual(parseCreateArgs(["."]), { id: ".", dir: undefined, ref: "main" });
    assert.equal(parseCreateArgs([".", "--dir", "x"]), null);
  });
});

describe("runCreate", () => {
  it("prints usage when the id is missing", async () => {
    const cwd = await workdir();
    const h = harness();
    assert.equal(await runCreate([], cwd, h.io), 1);
    assert.deepEqual(h.stderr, [CREATE_USAGE]);
    assert.equal(h.events.length, 0);
    await rm(cwd, { recursive: true });
  });

  it("rejects an invalid id before prompting or downloading", async () => {
    const cwd = await workdir();
    for (const id of ["Poll_Plugin", "poll--plugin", "1poll", "a".repeat(65)]) {
      const h = harness();
      assert.equal(await runCreate([id], cwd, h.io), 1);
      assert.match(h.stderr.join(""), /invalid plugin id/);
      assert.deepEqual(h.events, []);
      assert.deepEqual(h.fetched, []);
    }
    assert.deepEqual(await readdir(cwd), []);
    await rm(cwd, { recursive: true });
  });

  it("refuses a non-empty target and leaves it unchanged", async () => {
    const cwd = await workdir();
    await mkdir(join(cwd, "poll-plugin"));
    await writeFile(join(cwd, "poll-plugin/keep.txt"), "keep");
    const h = harness();
    assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 1);
    assert.match(h.stderr.join(""), /already exists and is not empty/);
    assert.deepEqual(h.events, []);
    assert.equal(await readFile(join(cwd, "poll-plugin/keep.txt"), "utf8"), "keep");
    await rm(cwd, { recursive: true });
  });

  it("accepts an existing empty target", async () => {
    const cwd = await workdir();
    await mkdir(join(cwd, "poll-plugin"));
    const h = harness();
    assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 0);
    assert.equal(await exists(join(cwd, "poll-plugin/plugin.json")), true);
    await rm(cwd, { recursive: true });
  });

  it("exits without a terminal and creates nothing", async () => {
    const cwd = await workdir();
    const h = harness({}, { isTTY: false });
    assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 1);
    assert.match(h.stderr.join(""), /interactive terminal/);
    assert.deepEqual(h.fetched, []);
    assert.deepEqual(await readdir(cwd), []);
    await rm(cwd, { recursive: true });
  });

  it("uses the defaults and installs, without storage or OpenSpec", async () => {
    const cwd = await workdir();
    const h = harness();
    assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 0);
    const manifest = JSON.parse(await readFile(join(cwd, "poll-plugin/plugin.json"), "utf8")) as {
      id: string;
      version: string;
      persona: { name: string };
      storage: boolean;
    };
    assert.deepEqual(
      {
        id: manifest.id,
        version: manifest.version,
        persona: manifest.persona.name,
        storage: manifest.storage,
      },
      { id: "poll-plugin", version: "0.1.0", persona: "Poll Plugin", storage: false },
    );
    assert.equal(await exists(join(cwd, "poll-plugin/prisma")), false);
    assert.equal(await exists(join(cwd, "poll-plugin/template.json")), false);
    assert.deepEqual(h.fetched, ["main"]);
    assert.deepEqual(h.spawned, [
      { command: "pnpm", args: ["install"], cwd: join(cwd, "poll-plugin") },
      {
        command: "pnpm",
        args: ["exec", "prettier", "--write", "."],
        cwd: join(cwd, "poll-plugin"),
      },
    ]);
    const outro = h.events.find((event) => event.startsWith("outro:")) ?? "";
    assert.match(outro, /pnpm build/);
    assert.match(outro, /pnpm run pack/);
    assert.doesNotMatch(outro, /db:generate/);
    assert.deepEqual(
      (await readdir(cwd)).filter((name) => name.startsWith(".")),
      [],
    );
    await rm(cwd, { recursive: true });
  });

  it("keeps storage, passes --ref and --dir, and mentions db:generate", async () => {
    const cwd = await workdir();
    const h = harness({ persona: "Poll", storage: true });
    assert.equal(
      await runCreate(["poll-plugin", "--ref", "v0.2.0", "--dir", "plugins/poll"], cwd, h.io),
      0,
    );
    assert.deepEqual(h.fetched, ["v0.2.0"]);
    assert.equal(await exists(join(cwd, "plugins/poll/prisma/schema.prisma")), true);
    assert.equal(
      await readFile(join(cwd, "plugins/poll/prisma/schema.prisma"), "utf8"),
      "p_poll_plugin\n",
    );
    assert.match(h.events.find((event) => event.startsWith("outro:")) ?? "", /db:generate/);
    await rm(cwd, { recursive: true });
  });

  it("runs openspec init after pnpm install when chosen", async () => {
    const cwd = await workdir();
    const h = harness({ openspec: true });
    assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 0);
    assert.deepEqual(
      h.spawned.map((call) => [call.command, ...call.args].join(" ")),
      ["pnpm install", "pnpm exec prettier --write .", "npx -y @fission-ai/openspec@latest init"],
    );
    await rm(cwd, { recursive: true });
  });

  it("stops the spinners before the first spawn", async () => {
    const cwd = await workdir();
    const h = harness();
    await runCreate(["poll-plugin"], cwd, h.io);
    const firstSpawn = h.events.indexOf("spawn:pnpm");
    const lastSpinner = h.events.map((event) => event.startsWith("spinner:")).lastIndexOf(true);
    assert.ok(firstSpawn > lastSpinner);
    const starts = h.events.filter((event) => event.startsWith("spinner:start")).length;
    const ends = h.events.filter((event) => /^spinner:(stop|fail)/.test(event)).length;
    assert.equal(starts, ends);
    await rm(cwd, { recursive: true });
  });

  it("warns and still exits 0 when pnpm install fails or cannot start", async () => {
    for (const spawn of [() => Promise.resolve(1), () => Promise.reject(new Error("ENOENT"))]) {
      const cwd = await workdir();
      const h = harness({}, { spawn });
      assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 0);
      assert.ok(h.events.some((event) => event.startsWith('warn:"pnpm install" failed')));
      assert.ok(h.events.some((event) => event.includes("pnpm exec prettier --write .")));
      assert.equal(await exists(join(cwd, "poll-plugin/plugin.json")), true);
      await rm(cwd, { recursive: true });
    }
  });

  it("cancels at each prompt without downloading or creating a folder", async () => {
    for (const answers of [{ persona: null }, { storage: null }, { openspec: null }] as Answers[]) {
      const cwd = await workdir();
      const h = harness(answers);
      assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 1);
      assert.ok(h.events.includes("cancel:Cancelled"));
      assert.deepEqual(h.fetched, []);
      assert.deepEqual(h.spawned, []);
      assert.deepEqual(await readdir(cwd), []);
      await rm(cwd, { recursive: true });
    }
  });

  it("leaves no target or temp folder when the download fails", async () => {
    const cwd = await workdir();
    const h = harness(
      {},
      {
        fetchTemplate: () =>
          Promise.reject(new Error('could not download template ref "nope" (HTTP 404)')),
      },
    );
    assert.equal(await runCreate(["poll-plugin", "--ref", "nope"], cwd, h.io), 1);
    assert.match(h.stderr.join(""), /nope/);
    assert.ok(h.events.some((event) => event.startsWith("spinner:fail")));
    assert.deepEqual(h.spawned, []);
    assert.equal(await exists(join(cwd, "poll-plugin")), false);
    assert.deepEqual(await readdir(cwd), []);
    await rm(cwd, { recursive: true });
  });

  it("leaves an existing empty target as it was when the render fails", async () => {
    const cwd = await workdir();
    await mkdir(join(cwd, "poll-plugin"));
    const h = harness({}, {}, async (dir) => {
      await writeFile(join(dir, "template.json"), "{nope");
    });
    assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 1);
    assert.match(h.stderr.join(""), /template\.json/);
    assert.deepEqual(await readdir(join(cwd, "poll-plugin")), []);
    assert.deepEqual(
      (await readdir(cwd)).filter((name) => name !== "poll-plugin"),
      [],
    );
    await rm(cwd, { recursive: true });
  });

  it("fails clearly when the template has no template.json", async () => {
    const cwd = await workdir();
    const h = harness({}, {}, async () => {
      return;
    });
    assert.equal(await runCreate(["poll-plugin"], cwd, h.io), 1);
    assert.match(h.stderr.join(""), /no template\.json/);
    assert.equal(await exists(join(cwd, "poll-plugin")), false);
    await rm(cwd, { recursive: true });
  });
});

describe("runCreate in the current folder", () => {
  async function folder(name: string): Promise<{ cwd: string; here: string }> {
    const cwd = await workdir();
    const here = join(cwd, name);
    await mkdir(here);
    return { cwd, here };
  }

  it("takes the id from the folder name", async () => {
    const { cwd, here } = await folder("poll-plugin");
    const h = harness();
    assert.equal(await runCreate(["."], here, h.io), 0);
    const manifest = JSON.parse(await readFile(join(here, "plugin.json"), "utf8")) as {
      id: string;
    };
    assert.equal(manifest.id, "poll-plugin");
    assert.deepEqual(h.spawned[0]?.cwd, here);
    const outro = h.events.find((event) => event.startsWith("outro:")) ?? "";
    assert.doesNotMatch(outro, /cd /);
    assert.match(outro, /pnpm build/);
    assert.deepEqual(
      (await readdir(cwd)).filter((name) => name !== "poll-plugin"),
      [],
    );
    await rm(cwd, { recursive: true });
  });

  it("writes next to an existing .git and leaves it untouched", async () => {
    const { cwd, here } = await folder("poll-plugin");
    await mkdir(join(here, ".git"));
    await writeFile(join(here, ".git/HEAD"), "ref: refs/heads/main\n");
    const h = harness({ storage: true });
    assert.equal(await runCreate(["."], here, h.io), 0);
    assert.equal(await readFile(join(here, ".git/HEAD"), "utf8"), "ref: refs/heads/main\n");
    assert.equal(await exists(join(here, "plugin.json")), true);
    assert.equal(await exists(join(here, "prisma/schema.prisma")), true);
    await rm(cwd, { recursive: true });
  });

  it("refuses a folder with .git and another file", async () => {
    const { cwd, here } = await folder("poll-plugin");
    await mkdir(join(here, ".git"));
    await writeFile(join(here, "notes.txt"), "keep");
    const h = harness();
    assert.equal(await runCreate(["."], here, h.io), 1);
    assert.match(h.stderr.join(""), /not empty/);
    assert.deepEqual(h.fetched, []);
    assert.equal(await readFile(join(here, "notes.txt"), "utf8"), "keep");
    await rm(cwd, { recursive: true });
  });

  it("rejects a folder name that is not a valid id", async () => {
    const { cwd, here } = await folder("My_Plugin");
    const h = harness();
    assert.equal(await runCreate(["."], here, h.io), 1);
    const message = h.stderr.join("");
    assert.match(message, /folder name "My_Plugin"/);
    assert.match(message, /Rename the folder, or run abinest create <id>/);
    assert.deepEqual(h.events, []);
    assert.deepEqual(await readdir(here), []);
    await rm(cwd, { recursive: true });
  });

  it("prints usage for a dot with --dir", async () => {
    const { cwd, here } = await folder("poll-plugin");
    const h = harness();
    assert.equal(await runCreate([".", "--dir", "other"], here, h.io), 1);
    assert.deepEqual(h.stderr, [CREATE_USAGE]);
    await rm(cwd, { recursive: true });
  });

  it("keeps .git when the render fails", async () => {
    const { cwd, here } = await folder("poll-plugin");
    await mkdir(join(here, ".git"));
    const h = harness({}, {}, async (dir) => {
      await writeFile(join(dir, "template.json"), "{nope");
    });
    assert.equal(await runCreate(["."], here, h.io), 1);
    assert.deepEqual(await readdir(here), [".git"]);
    await rm(cwd, { recursive: true });
  });
});

describe("runAbinest create", () => {
  it("lists create in the usage text", () => {
    assert.match(ABINEST_USAGE, /create <id\|\.> \[--dir <path>\] \[--ref <ref>\]/);
  });

  it("dispatches create to runCreate", async () => {
    const cwd = await workdir();
    const h = harness();
    const code = await runAbinest(
      "create",
      cwd,
      h.io.stderr,
      undefined,
      ["poll-plugin"],
      undefined,
      h.io,
    );
    assert.equal(code, 0);
    assert.equal(await exists(join(cwd, "poll-plugin/plugin.json")), true);
    await rm(cwd, { recursive: true });
  });
});
