import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ABINEST_USAGE, runAbinest } from "./cli.js";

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
});
