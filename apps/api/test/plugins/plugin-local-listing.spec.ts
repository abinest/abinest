import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import {
  localPluginFolder,
  readLocalListingFile,
  scanLocalListing,
} from "../../src/plugins/plugin-local-listing";

describe("local plugin listing files", () => {
  let root: string;
  let folder: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "plugin-local-listing-"));
    folder = join(root, "hello");
    await mkdir(join(folder, "screenshots"), { recursive: true });
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  function put(path: string, content = "x") {
    return writeFile(join(folder, path), content);
  }

  describe("scanLocalListing", () => {
    it("finds the icon, the changelog and the screenshots", async () => {
      await put("icon.png");
      await put("CHANGELOG.md");
      await put("screenshots/02.webp");
      await put("screenshots/01.png");
      expect(await scanLocalListing(folder)).toEqual({
        version: "local",
        icon: "icon.png",
        changelog: "CHANGELOG.md",
        screenshots: ["screenshots/01.png", "screenshots/02.webp"],
      });
    });

    it("keeps the first eight screenshots in name order", async () => {
      for (let i = 10; i >= 1; i--) {
        await put(`screenshots/${String(i).padStart(2, "0")}.png`);
      }
      const { screenshots } = await scanLocalListing(folder);
      expect(screenshots).toHaveLength(8);
      expect(screenshots[0]).toBe("screenshots/01.png");
      expect(screenshots[7]).toBe("screenshots/08.png");
    });

    it("ignores hidden files and other extensions", async () => {
      await put("screenshots/.hidden.png");
      await put("screenshots/notes.txt");
      await put("screenshots/01.png");
      expect((await scanLocalListing(folder)).screenshots).toEqual(["screenshots/01.png"]);
    });

    it("ignores a linked icon and a linked screenshot", async () => {
      await put("real.png");
      await symlink(join(folder, "real.png"), join(folder, "icon.png"));
      await symlink(join(folder, "real.png"), join(folder, "screenshots", "01.png"));
      const files = await scanLocalListing(folder);
      expect(files.icon).toBeNull();
      expect(files.screenshots).toEqual([]);
    });

    it("ignores a linked screenshots folder", async () => {
      await rm(join(folder, "screenshots"), { recursive: true });
      await mkdir(join(root, "elsewhere"));
      await writeFile(join(root, "elsewhere", "01.png"), "x");
      await symlink(join(root, "elsewhere"), join(folder, "screenshots"));
      expect((await scanLocalListing(folder)).screenshots).toEqual([]);
    });

    it("finds nothing in a folder without listing files", async () => {
      expect(await scanLocalListing(folder)).toEqual({
        version: "local",
        icon: null,
        changelog: null,
        screenshots: [],
      });
    });

    it("finds nothing when the folder is missing", async () => {
      const files = await scanLocalListing(join(root, "missing"));
      expect(files).toMatchObject({ icon: null, changelog: null, screenshots: [] });
    });

    it("reads through a plugin folder that links to a checkout", async () => {
      await put("icon.png");
      const linked = join(root, "linked");
      await symlink(folder, linked);
      expect((await scanLocalListing(linked)).icon).toBe("icon.png");
    });
  });

  describe("readLocalListingFile", () => {
    it("returns the bytes of a regular file within the limit", async () => {
      await put("icon.png", "abc");
      expect(await readLocalListingFile(join(folder, "icon.png"), 3)).toEqual(Buffer.from("abc"));
    });

    it.each([
      ["is larger than the limit", async () => put("icon.png", "abcd"), "icon.png"],
      ["is missing", async () => undefined, "icon.png"],
      ["is a directory", async () => undefined, "screenshots"],
    ])("fails when the file %s", async (_name, arrange, file) => {
      await arrange();
      await expect(readLocalListingFile(join(folder, file), 3)).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_DOWNLOAD_FAILED,
      });
    });

    it("fails with an application error", async () => {
      await expect(readLocalListingFile(join(folder, "icon.png"), 3)).rejects.toBeInstanceOf(
        AppException,
      );
    });
  });

  describe("localPluginFolder", () => {
    it("resolves a plugin id inside the plugins directory", () => {
      expect(localPluginFolder(root, "hello-plugin")).toBe(join(root, "hello-plugin"));
    });

    it.each(["..", "../secrets", "a/b", "a\\b", "", ".hidden", "/etc"])(
      "refuses %j",
      (pluginId) => {
        expect(localPluginFolder(root, pluginId)).toBeNull();
      },
    );
  });
});
