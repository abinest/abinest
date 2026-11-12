import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ABITRACK_USAGE, runAbitrack } from "./cli.js";

describe("runAbitrack", () => {
  it("prints usage for an unknown command", async () => {
    let written = "";
    const code = await runAbitrack("publish", "/tmp", {
      write(chunk: string) {
        written += chunk;
      },
    });
    assert.equal(code, 1);
    assert.equal(written, ABITRACK_USAGE);
  });

  it("prints usage when migrate is missing --create-only or --name", async () => {
    let written = "";
    const code = await runAbitrack(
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
    assert.equal(written, ABITRACK_USAGE);
    written = "";
    const code2 = await runAbitrack(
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
    assert.equal(written, ABITRACK_USAGE);
  });

  it("runs prisma migrate --create-only with the given name", async () => {
    const ran: { args: string[]; cwd: string }[] = [];
    const code = await runAbitrack(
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
    const code = await runAbitrack(undefined, "/tmp", {
      write(chunk: string) {
        written += chunk;
      },
    });
    assert.equal(code, 1);
    assert.equal(written, ABITRACK_USAGE);
  });
});
