import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { after, before, describe, it } from "node:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

import { precompress } from "../../scripts/precompress.ts";

const LARGE = "a".repeat(2000);
const FILES: Record<string, string> = {
  "index.html": LARGE,
  "assets/index-abc.js": LARGE,
  "assets/index-abc.css": LARGE,
  "icons/logo.svg": LARGE,
  "manifest.json": LARGE,
  "at-threshold.js": "a".repeat(256),
  "below-threshold.js": "a".repeat(255),
  "sounds/bell.mp3": LARGE,
  "assets/font.woff2": LARGE,
};

describe("precompress", () => {
  let dir: string;
  let compressed: string[];

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), "abinest-precompress-"));
    for (const [name, content] of Object.entries(FILES)) {
      await mkdir(dirname(join(dir, name)), { recursive: true });
      await writeFile(join(dir, name), content);
    }
    compressed = await precompress(dir);
  });

  after(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("compresses the text files of at least 256 bytes and no others", () => {
    assert.deepEqual(compressed.map((path) => relative(dir, path)).sort(), [
      "assets/index-abc.css",
      "assets/index-abc.js",
      "at-threshold.js",
      "icons/logo.svg",
      "index.html",
      "manifest.json",
    ]);
    for (const name of ["below-threshold.js", "sounds/bell.mp3", "assets/font.woff2"]) {
      assert.equal(existsSync(join(dir, `${name}.br`)), false, name);
      assert.equal(existsSync(join(dir, `${name}.gz`)), false, name);
    }
  });

  it("writes variants that decompress to the original bytes", async () => {
    for (const path of compressed) {
      const original = await readFile(path);
      assert.deepEqual(brotliDecompressSync(await readFile(`${path}.br`)), original);
      assert.deepEqual(gunzipSync(await readFile(`${path}.gz`)), original);
    }
  });

  it("does not compress its own output when run again", async () => {
    const before = await readdir(dir, { recursive: true });

    await precompress(dir);

    assert.deepEqual((await readdir(dir, { recursive: true })).sort(), before.sort());
  });
});
