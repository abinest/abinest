import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

import * as tar from "tar";

import { fetchTemplateFromGitHub, tokenFromEnv } from "../src/template-fetch.js";

describe("fetchTemplateFromGitHub", () => {
  let server: Server;
  let base: string;
  let root: string;
  const seen: (string | undefined)[] = [];

  before(async () => {
    root = await mkdtemp(join(tmpdir(), "abinest-fetch-"));
    const top = join(root, "plugin-template-main");
    await mkdir(join(top, "src"), { recursive: true });
    await writeFile(join(top, "src/a.txt"), "hello");
    const archive = join(root, "t.tgz");
    await tar.c({ gzip: true, file: archive, cwd: root }, ["plugin-template-main"]);
    const bytes = await readFile(archive);
    server = createServer((req, res) => {
      seen.push(req.headers.authorization);
      if (req.url === "/private") {
        if (req.headers.authorization === "Bearer secret-token") {
          res.writeHead(200, { "content-type": "application/gzip" });
          res.end(bytes);
        } else {
          res.writeHead(404);
          res.end("not found");
        }
      } else if (req.url === "/main") {
        res.writeHead(200, { "content-type": "application/gzip" });
        res.end(bytes);
      } else {
        res.writeHead(404);
        res.end("not found");
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });

  after(async () => {
    server.close();
    await rm(root, { recursive: true });
  });

  it("extracts the tarball without its top folder", async () => {
    const dest = join(root, "dest");
    await mkdir(dest);
    await fetchTemplateFromGitHub("main", dest, { baseUrl: base });
    assert.equal(await readFile(join(dest, "src/a.txt"), "utf8"), "hello");
  });

  it("names the ref and status for an unknown ref", async () => {
    const dest = join(root, "dest2");
    await mkdir(dest);
    await assert.rejects(
      fetchTemplateFromGitHub("no-such-ref", dest, { baseUrl: base }),
      /no-such-ref.*HTTP 404/,
    );
  });

  it("names the ref when the server is unreachable", async () => {
    const dest = join(root, "dest3");
    await mkdir(dest);
    await assert.rejects(
      fetchTemplateFromGitHub("main", dest, { baseUrl: "http://127.0.0.1:1" }),
      /could not download template ref "main"/,
    );
  });

  it("sends no credential without a token", async () => {
    const dest = join(root, "dest4");
    await mkdir(dest);
    seen.length = 0;
    await fetchTemplateFromGitHub("main", dest, { baseUrl: base });
    assert.deepEqual(seen, [undefined]);
  });

  it("sends the token as a bearer credential", async () => {
    const dest = join(root, "dest5");
    await mkdir(dest);
    seen.length = 0;
    await fetchTemplateFromGitHub("private", dest, { baseUrl: base, token: "secret-token" });
    assert.deepEqual(seen, ["Bearer secret-token"]);
    assert.equal(await readFile(join(dest, "src/a.txt"), "utf8"), "hello");
  });

  it("says no token was sent when a private ref is refused", async () => {
    const dest = join(root, "dest6");
    await mkdir(dest);
    await assert.rejects(
      fetchTemplateFromGitHub("private", dest, { baseUrl: base }),
      /HTTP 404\)\. No token was sent.*GITHUB_TOKEN, GH_TOKEN, NODE_AUTH_TOKEN/,
    );
  });

  it("says a token was sent without printing it when the ref is still refused", async () => {
    const dest = join(root, "dest7");
    await mkdir(dest);
    await assert.rejects(
      fetchTemplateFromGitHub("private", dest, { baseUrl: base, token: "wrong-token" }),
      (error: Error) =>
        /A token was sent.*Contents: read/.test(error.message) &&
        !error.message.includes("wrong-token"),
    );
  });

  it("reads the first non-empty token variable", () => {
    assert.equal(tokenFromEnv({}), undefined);
    assert.equal(tokenFromEnv({ GITHUB_TOKEN: " ", NODE_AUTH_TOKEN: "n" }), "n");
    assert.equal(tokenFromEnv({ GH_TOKEN: "g", NODE_AUTH_TOKEN: "n" }), "g");
    assert.equal(tokenFromEnv({ GITHUB_TOKEN: "a", GH_TOKEN: "g", NODE_AUTH_TOKEN: "n" }), "a");
  });
});
