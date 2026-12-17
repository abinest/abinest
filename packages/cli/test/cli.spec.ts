import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { ABINEST_USAGE, runAbinest } from "../src/cli.js";

import { LISTED_MANIFEST, LISTING_FILES } from "./listing-fixture.js";

async function writeListing(root: string): Promise<void> {
  await mkdir(join(root, "screenshots"), { recursive: true });
  await writeFile(join(root, "plugin.json"), JSON.stringify(LISTED_MANIFEST));
  for (const [path, content] of Object.entries(LISTING_FILES)) {
    await writeFile(join(root, path), content);
  }
}

describe("runAbinest", () => {
  it("prints usage for an unknown command", async () => {
    let written = "";
    const code = await runAbinest("publish", "/tmp", {
      write(chunk: string) {
        written += chunk;
      },
    });
    assert.equal(code, 1);
    assert.equal(written, ABINEST_USAGE);
  });

  it("prints usage when migrate is missing --create-only or --name", async () => {
    let written = "";
    const code = await runAbinest(
      "migrate",
      "/tmp",
      {
        write(chunk: string) {
          written += chunk;
        },
      },
      undefined,
      ["--name", "add_hello_calls"],
    );
    assert.equal(code, 1);
    assert.equal(written, ABINEST_USAGE);
    written = "";
    const code2 = await runAbinest(
      "migrate",
      "/tmp",
      {
        write(chunk: string) {
          written += chunk;
        },
      },
      undefined,
      ["--create-only"],
    );
    assert.equal(code2, 1);
    assert.equal(written, ABINEST_USAGE);
  });

  it("runs prisma migrate --create-only with the given name", async () => {
    const ran: { args: string[]; cwd: string }[] = [];
    const code = await runAbinest(
      "migrate",
      "/tmp/hello",
      {
        write() {
          return;
        },
      },
      undefined,
      ["--create-only", "--name", "add_hello_calls"],
      async (args, cwd) => {
        ran.push({ args, cwd });
      },
    );
    assert.equal(code, 0);
    assert.deepEqual(ran, [
      {
        args: ["migrate", "dev", "--create-only", "--name", "add_hello_calls"],
        cwd: "/tmp/hello",
      },
    ]);
  });

  it("prints usage when the command is missing", async () => {
    let written = "";
    const code = await runAbinest(undefined, "/tmp", {
      write(chunk: string) {
        written += chunk;
      },
    });
    assert.equal(code, 1);
    assert.equal(written, ABINEST_USAGE);
  });

  it("lists pack in the usage text for an unknown command", async () => {
    let written = "";
    const code = await runAbinest("unknown", "/tmp", {
      write(chunk: string) {
        written += chunk;
      },
    });
    assert.equal(code, 1);
    assert.match(written, /pack \[--out <dir>\]/);
  });

  it("prints usage when pack --out has no directory", async () => {
    let written = "";
    const code = await runAbinest(
      "pack",
      "/tmp",
      {
        write(chunk: string) {
          written += chunk;
        },
      },
      undefined,
      ["--out"],
    );
    assert.equal(code, 1);
    assert.equal(written, ABINEST_USAGE);
  });

  it("builds and packs an unbuilt plugin into out/ by default", async () => {
    const parent = await mkdtemp(join(tmpdir(), "cli-pack-"));
    const root = join(parent, "hello");
    try {
      await mkdir(join(root, "src"), { recursive: true });
      await writeListing(root);
      await writeFile(join(root, "src/index.ts"), "export default { start() {} };\n");
      const code = await runAbinest("pack", root, {
        write() {
          return;
        },
      });
      assert.equal(code, 0);
      await access(join(root, "dist/index.js"));
      const checksum = await readFile(join(root, "out/hello-0.0.1.tgz.sha256"), "utf8");
      assert.match(checksum, /^[0-9a-f]{64} {2}hello-0\.0\.1\.tgz\n$/);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("does not call the Prisma runner for build or pack when a schema exists", async () => {
    const parent = await mkdtemp(join(tmpdir(), "cli-pack-"));
    const root = join(parent, "hello");
    const ran: string[][] = [];
    try {
      await mkdir(join(root, "src"), { recursive: true });
      await mkdir(join(root, "prisma"), { recursive: true });
      await writeListing(root);
      await writeFile(join(root, "src/index.ts"), "export default { start() {} };\n");
      await writeFile(join(root, "prisma/schema.prisma"), "this is not a valid schema\n");
      const stderr = {
        write() {
          return;
        },
      };
      const runner = async (args: string[]): Promise<void> => {
        ran.push(args);
      };
      assert.equal(await runAbinest("build", root, stderr, undefined, [], runner), 0);
      assert.equal(await runAbinest("pack", root, stderr, undefined, [], runner), 0);
      assert.deepEqual(ran, []);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  it("writes the archive into --out when given", async () => {
    const parent = await mkdtemp(join(tmpdir(), "cli-pack-"));
    const root = join(parent, "hello");
    try {
      await mkdir(join(root, "src"), { recursive: true });
      await writeListing(root);
      await writeFile(join(root, "src/index.ts"), "export default { start() {} };\n");
      const code = await runAbinest(
        "pack",
        root,
        {
          write() {
            return;
          },
        },
        undefined,
        ["--out", "../artifacts"],
      );
      assert.equal(code, 0);
      await access(join(parent, "artifacts/hello-0.0.1.tgz"));
      await assert.rejects(() => access(join(root, "out")));
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  const invalidManifests = [
    {
      title: "both engines forms",
      manifest: { engines: { abinest: ">=0.3.0", core: ">=0.3.0", sdk: ">=0.3.0" } },
      message:
        "plugin.json is invalid:\n" +
        "✖ Declare either engines.abinest, or the deprecated engines.core with engines.sdk\n" +
        "  → at engines",
    },
    {
      title: "an invalid id",
      manifest: { id: "Hello" },
      message:
        "plugin.json is invalid:\n" +
        "✖ Invalid string: must match pattern /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/\n" +
        "  → at id",
    },
    {
      title: "several problems at once",
      manifest: { id: "Hello", engines: { abinest: "not a range" } },
      message:
        "plugin.json is invalid:\n" +
        "✖ Invalid string: must match pattern /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/\n" +
        "  → at id\n" +
        "✖ Invalid semver range\n" +
        "  → at engines.abinest",
    },
  ];

  for (const command of ["build", "watch", "pack"]) {
    for (const { title, manifest, message } of invalidManifests) {
      it(`${command} reports ${title} as text without a stack trace`, async () => {
        const parent = await mkdtemp(join(tmpdir(), "cli-manifest-"));
        const root = join(parent, "hello");
        try {
          await mkdir(join(root, "src"), { recursive: true });
          await writeListing(root);
          await writeFile(
            join(root, "plugin.json"),
            JSON.stringify({ ...LISTED_MANIFEST, ...manifest }),
          );
          await writeFile(join(root, "src/index.ts"), "export default { start() {} };\n");
          const errors: string[] = [];
          let written = "";
          const code = await runAbinest(
            command,
            root,
            {
              write(chunk: string) {
                written += chunk;
              },
            },
            {
              info: () => undefined,
              warn: () => undefined,
              error: (text) => {
                errors.push(text);
              },
            },
          );
          assert.equal(code, 1);
          assert.deepEqual(errors, [message]);
          assert.equal(written, "");
          await assert.rejects(() => access(join(root, "dist")));
          await assert.rejects(() => access(join(root, "out")));
        } finally {
          await rm(parent, { recursive: true, force: true });
        }
      });
    }
  }

  it("exits 1 and writes no archive when the build fails", async () => {
    const parent = await mkdtemp(join(tmpdir(), "cli-pack-"));
    const root = join(parent, "hello");
    try {
      await mkdir(join(root, "src"), { recursive: true });
      await writeListing(root);
      await writeFile(join(root, "src/index.ts"), "export default {{{\n");
      const code = await runAbinest("pack", root, {
        write() {
          return;
        },
      });
      assert.equal(code, 1);
      await assert.rejects(() => access(join(root, "out")));
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
});
