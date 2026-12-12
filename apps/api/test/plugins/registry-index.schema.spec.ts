import { registryIndexSchema } from "../../src/plugins/dto/registry-index.schema";

/** The sample from abinest/plugin-registry's README. */
const readmeSample = {
  formatVersion: 1,
  plugins: {
    "hello-plugin": {
      repository: "abinest/hello-plugin",
      releases: [
        {
          version: "0.2.0",
          prerelease: false,
          publishedAt: "2026-11-20T09:15:00Z",
          manifest: {
            id: "hello-plugin",
            version: "0.2.0",
            engines: { core: "^0.1.0", sdk: "^0.1.0" },
            persona: { name: "Hello" },
            storage: true,
            ui: true,
          },
          assets: {
            archive: {
              name: "hello-plugin-0.2.0.tgz",
              url: "https://api.github.com/repos/abinest/hello-plugin/releases/assets/123",
            },
            checksum: {
              name: "hello-plugin-0.2.0.tgz.sha256",
              url: "https://api.github.com/repos/abinest/hello-plugin/releases/assets/124",
            },
            manifest: {
              name: "plugin.json",
              url: "https://api.github.com/repos/abinest/hello-plugin/releases/assets/125",
            },
          },
        },
      ],
    },
  },
};

describe("registryIndexSchema", () => {
  it("parses the README sample", () => {
    const index = registryIndexSchema.parse(readmeSample);
    expect(index.plugins["hello-plugin"].releases[0].assets.archive.name).toBe(
      "hello-plugin-0.2.0.tgz",
    );
  });

  it("keeps unknown fields instead of rejecting them", () => {
    const index = registryIndexSchema.parse({ ...readmeSample, generatedBy: "future" });
    expect(index).toMatchObject({ generatedBy: "future" });
  });

  describe("listing", () => {
    const withListing = (listing: unknown) => ({
      ...readmeSample,
      plugins: { "hello-plugin": { ...readmeSample.plugins["hello-plugin"], listing } },
    });
    const parseListing = (listing: unknown) =>
      registryIndexSchema.parse(withListing(listing)).plugins["hello-plugin"];

    it("reads a full listing and keeps unknown keys", () => {
      const listing = {
        version: "0.2.0",
        icon: "listing/hello-plugin/icon.png",
        screenshots: ["listing/hello-plugin/screenshots/01.png"],
        changelog: "listing/hello-plugin/CHANGELOG.md",
        generatedAt: "later",
      };
      expect(parseListing(listing).listing).toEqual(listing);
    });

    it("reads a listing that has only a version and a changelog", () => {
      const listing = { version: "0.2.0", changelog: "listing/hello-plugin/CHANGELOG.md" };
      expect(parseListing(listing).listing).toEqual(listing);
    });

    it("leaves a plugin without a listing as it was", () => {
      expect(
        registryIndexSchema.parse(readmeSample).plugins["hello-plugin"].listing,
      ).toBeUndefined();
    });

    it.each([
      ["a string", "listing"],
      ["a missing version", { icon: "listing/hello-plugin/icon.png" }],
      ["an icon that is not a string", { version: "0.2.0", icon: 5 }],
      ["screenshots that are not an array", { version: "0.2.0", screenshots: "a.png" }],
      [
        "nine screenshots",
        {
          version: "0.2.0",
          screenshots: Array.from({ length: 9 }, (_, i) => `listing/x/${i}.png`),
        },
      ],
    ])("drops a listing that is %s and keeps the releases", (_name, listing) => {
      const plugin = parseListing(listing);
      expect(plugin.listing).toBeUndefined();
      expect(plugin.releases).toHaveLength(1);
    });
  });

  it("rejects another format version", () => {
    expect(registryIndexSchema.safeParse({ ...readmeSample, formatVersion: 2 }).success).toBe(
      false,
    );
  });

  it("rejects an index without plugins", () => {
    expect(registryIndexSchema.safeParse({ formatVersion: 1 }).success).toBe(false);
  });
});
