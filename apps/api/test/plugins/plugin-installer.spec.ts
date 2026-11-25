import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErrorCode } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import { t as listArchive } from "tar";

import { type AppException } from "../../src/common/errors/app.exception";
import { PluginInstaller } from "../../src/plugins/plugin-installer";
import { type PluginRegistryClient } from "../../src/plugins/plugin-registry.client";
import { pluginStagingRoot } from "../../src/plugins/plugins-directory";
import { type InstallableRelease } from "../../src/plugins/plugins.types";

import { checksumLine, invalidPluginArchives, validPluginArchive } from "./fixtures/plugin-archive";

const ARCHIVE_URL = "https://api.github.com/repos/abinest/hello-plugin/releases/assets/1";
const CHECKSUM_URL = "https://api.github.com/repos/abinest/hello-plugin/releases/assets/2";
const ARCHIVE_NAME = "hello-plugin-0.1.0.tgz";

function releaseOf(version = "0.1.0"): InstallableRelease {
  return {
    version,
    source: {
      version,
      prerelease: false,
      publishedAt: "2026-11-18T09:33:01Z",
      manifest: {},
      assets: {
        archive: { name: ARCHIVE_NAME, url: ARCHIVE_URL },
        checksum: { name: `${ARCHIVE_NAME}.sha256`, url: CHECKSUM_URL },
      },
    },
  };
}

async function listPaths(bytes: Buffer, dir: string): Promise<string[]> {
  const file = join(dir, "listing.tgz");
  await writeFile(file, bytes);
  const paths: string[] = [];
  await listArchive({ file, onReadEntry: (entry) => paths.push(entry.path) });
  return paths;
}

describe("plugin archive fixtures", () => {
  it("produce gzipped tarballs with the requested entries", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fixtures-"));
    try {
      expect(await listPaths(validPluginArchive(), dir)).toEqual(["dist/index.js", "plugin.json"]);
      expect(await listPaths(invalidPluginArchives().traversal, dir)).toEqual([
        "plugin.json",
        "../evil.js",
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("PluginInstaller", () => {
  let base: string;
  let pluginsDir: string;
  const download = jest.fn<Promise<Buffer>, [string, number]>();
  const installer = new PluginInstaller({ download } as unknown as PluginRegistryClient);

  function serve(archive: Buffer, checksum = checksumLine(archive, ARCHIVE_NAME)) {
    download.mockImplementation(async (url) =>
      url === CHECKSUM_URL ? Buffer.from(checksum) : archive,
    );
  }

  async function expectNoLeftovers(): Promise<void> {
    const staging = pluginStagingRoot(pluginsDir);
    const left = existsSync(staging) ? await readdir(staging) : [];
    expect(left).toEqual([]);
  }

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    download.mockReset();
    base = await mkdtemp(join(tmpdir(), "installer-"));
    pluginsDir = join(base, "plugins");
    await mkdir(pluginsDir);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(base, { recursive: true, force: true });
  });

  it("installs a valid archive into PLUGINS_DIR/<id>", async () => {
    serve(validPluginArchive());
    const root = await installer.install("hello-plugin", releaseOf(), pluginsDir);
    expect(root).toBe(join(pluginsDir, "hello-plugin"));
    const manifest = JSON.parse(await readFile(join(root, "plugin.json"), "utf8")) as {
      version: string;
    };
    expect(manifest.version).toBe("0.1.0");
    expect(existsSync(join(root, "dist/index.js"))).toBe(true);
    await expectNoLeftovers();
  });

  it("downloads the checksum before the archive", async () => {
    serve(validPluginArchive());
    await installer.install("hello-plugin", releaseOf(), pluginsDir);
    expect(download.mock.calls.map(([url]) => url)).toEqual([CHECKSUM_URL, ARCHIVE_URL]);
  });

  it("rejects a checksum mismatch with PLUGIN_DOWNLOAD_FAILED", async () => {
    serve(validPluginArchive(), checksumLine(Buffer.from("other"), ARCHIVE_NAME));
    await expect(installer.install("hello-plugin", releaseOf(), pluginsDir)).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_DOWNLOAD_FAILED,
    } satisfies Partial<AppException>);
    expect(existsSync(join(pluginsDir, "hello-plugin"))).toBe(false);
    await expectNoLeftovers();
  });

  it("rejects a checksum line that names another file", async () => {
    const archive = validPluginArchive();
    serve(archive, checksumLine(archive, "other-0.1.0.tgz"));
    await expect(installer.install("hello-plugin", releaseOf(), pluginsDir)).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_DOWNLOAD_FAILED,
    } satisfies Partial<AppException>);
  });

  it("rejects a malformed checksum line", async () => {
    serve(validPluginArchive(), "not a checksum\n");
    await expect(installer.install("hello-plugin", releaseOf(), pluginsDir)).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_DOWNLOAD_FAILED,
    } satisfies Partial<AppException>);
  });

  it.each(Object.entries(invalidPluginArchives()))(
    "rejects the %s archive with PLUGIN_ARCHIVE_INVALID and writes nothing outside staging",
    async (_name, archive) => {
      serve(archive);
      await expect(
        installer.install("hello-plugin", releaseOf(), pluginsDir),
      ).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_ARCHIVE_INVALID,
      } satisfies Partial<AppException>);
      expect(await readdir(base)).toEqual(["plugins"]);
      expect((await readdir(pluginsDir)).filter((name) => name !== ".staging")).toEqual([]);
      expect(existsSync("/tmp/evil.js")).toBe(false);
      await expectNoLeftovers();
    },
  );

  it("refuses to replace an existing plugin folder", async () => {
    await mkdir(join(pluginsDir, "hello-plugin", "dist"), { recursive: true });
    serve(validPluginArchive());
    await expect(installer.install("hello-plugin", releaseOf(), pluginsDir)).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_ALREADY_INSTALLED,
    } satisfies Partial<AppException>);
    expect(await readdir(join(pluginsDir, "hello-plugin"))).toEqual(["dist"]);
    await expectNoLeftovers();
  });

  describe("stage", () => {
    it("unpacks into the staging area and leaves PLUGINS_DIR/<id> alone", async () => {
      serve(validPluginArchive());
      const staging = await installer.stage("hello-plugin", releaseOf(), pluginsDir);
      expect(staging.startsWith(pluginStagingRoot(pluginsDir))).toBe(true);
      expect(existsSync(join(staging, "plugin.json"))).toBe(true);
      expect(existsSync(join(pluginsDir, "hello-plugin"))).toBe(false);
    });

    it("stages next to an existing plugin folder without touching it", async () => {
      await mkdir(join(pluginsDir, "hello-plugin", "dist"), { recursive: true });
      serve(validPluginArchive());
      const staging = await installer.stage("hello-plugin", releaseOf(), pluginsDir);
      expect(existsSync(join(staging, "plugin.json"))).toBe(true);
      expect(await readdir(join(pluginsDir, "hello-plugin"))).toEqual(["dist"]);
    });

    it("removes its folder when verification fails", async () => {
      serve(validPluginArchive(), "0".repeat(64) + `  ${ARCHIVE_NAME}\n`);
      await expect(installer.stage("hello-plugin", releaseOf(), pluginsDir)).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_DOWNLOAD_FAILED,
      } satisfies Partial<AppException>);
      await expectNoLeftovers();
    });
  });

  it("passes a download failure through unchanged", async () => {
    download.mockRejectedValue(
      Object.assign(new Error("gone"), { code: "PLUGIN_DOWNLOAD_FAILED" }),
    );
    await expect(installer.install("hello-plugin", releaseOf(), pluginsDir)).rejects.toMatchObject({
      code: "PLUGIN_DOWNLOAD_FAILED",
    });
    expect(existsSync(pluginStagingRoot(pluginsDir))).toBe(false);
  });
});
