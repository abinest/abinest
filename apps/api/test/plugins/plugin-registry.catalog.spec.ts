import { ErrorCode } from "@abinest/contracts";

import { type AppException } from "../../src/common/errors/app.exception";
import {
  registryIndexSchema,
  type RegistryIndex,
} from "../../src/plugins/dto/registry-index.schema";
import {
  buildCatalog,
  selectRelease,
  toRegistryEntry,
} from "../../src/plugins/plugin-registry.catalog";
import { type CatalogEntry } from "../../src/plugins/plugins.types";

const host = { abinest: "0.3.0" };
const okEngines = { abinest: "^0.2.0" };

interface ReleaseInput {
  version: string;
  prerelease?: boolean;
  publishedAt?: string;
  manifest?: unknown;
  engines?: unknown;
}

function release(input: ReleaseInput) {
  return {
    version: input.version,
    prerelease: input.prerelease ?? false,
    publishedAt: input.publishedAt ?? "2026-11-18T09:00:00Z",
    manifest:
      "manifest" in input
        ? input.manifest
        : { id: "hello-plugin", version: input.version, engines: input.engines ?? okEngines },
    assets: {
      archive: { name: `hello-plugin-${input.version}.tgz`, url: "https://api.github.com/a" },
      checksum: {
        name: `hello-plugin-${input.version}.tgz.sha256`,
        url: "https://api.github.com/c",
      },
    },
  };
}

function indexOf(...releases: ReturnType<typeof release>[]): RegistryIndex {
  return {
    formatVersion: 1,
    plugins: { "hello-plugin": { repository: "abinest/hello-plugin", releases } },
  };
}

function entryOf(index: RegistryIndex, versions = host): CatalogEntry {
  const entry = buildCatalog(index, versions).get("hello-plugin");
  if (!entry) {
    throw new Error("hello-plugin missing from catalog");
  }
  return entry;
}

function codeThrownBy(run: () => unknown): ErrorCode | undefined {
  try {
    run();
  } catch (error) {
    return (error as AppException).code;
  }
  return undefined;
}

describe("buildCatalog", () => {
  it("marks a release compatible when the host satisfies its engines", () => {
    const entry = entryOf(indexOf(release({ version: "0.1.0" })));
    expect(toRegistryEntry(entry)).toEqual({
      repository: "abinest/hello-plugin",
      latestVersion: "0.1.0",
      releases: [
        {
          version: "0.1.0",
          prerelease: false,
          publishedAt: "2026-11-18T09:00:00Z",
          compatible: true,
        },
      ],
    });
  });

  it.each([
    ["engines.abinest at the host version", { abinest: ">=0.3.0" }, true],
    ["the deprecated keys", { core: "^0.2.0", sdk: "^0.2.0" }, true],
    ["a deprecated engines.sdk newer than the host", { core: "^0.2.0", sdk: ">=99.0.0" }, true],
    ["engines.abinest newer than the host", { abinest: ">=99.0.0" }, false],
    ["engines.core newer than the host", { core: ">=99.0.0", sdk: "^0.2.0" }, false],
    ["engines.abinest below the minimum supported version", { abinest: "^0.1.0" }, false],
    ["engines.core below the minimum supported version", { core: "^0.1.0", sdk: "^0.2.0" }, false],
    ["both forms", { abinest: ">=0.3.0", core: ">=0.3.0", sdk: ">=0.3.0" }, false],
  ])("judges a release with %s as compatible: %s", (_name, engines, compatible) => {
    const entry = entryOf(indexOf(release({ version: "0.1.0", engines })));
    expect(entry.releases[0]?.compatible).toBe(compatible);
    expect(entry.latestVersion).toBe(compatible ? "0.1.0" : null);
  });

  it("skips a prerelease for latestVersion but lists it first", () => {
    const entry = entryOf(
      indexOf(release({ version: "0.2.0", prerelease: true }), release({ version: "0.1.0" })),
    );
    expect(entry.latestVersion).toBe("0.1.0");
    expect(entry.releases.map((r) => r.version)).toEqual(["0.2.0", "0.1.0"]);
  });

  it("has no latestVersion when nothing is compatible", () => {
    const engines = { abinest: "^99.0.0" };
    const entry = entryOf(
      indexOf(release({ version: "0.2.0", engines }), release({ version: "0.1.0", engines })),
    );
    expect(entry.latestVersion).toBeNull();
  });

  it("lists a manifest without engines as incompatible", () => {
    const entry = entryOf(
      indexOf(release({ version: "0.1.0", manifest: { id: "hello-plugin", version: "0.1.0" } })),
    );
    expect(entry.releases[0]).toMatchObject({
      version: "0.1.0",
      compatible: false,
      manifest: null,
    });
  });

  it("lists a manifest whose id or version disagrees with the index as incompatible", () => {
    const entry = entryOf(
      indexOf(
        release({
          version: "0.2.0",
          manifest: { id: "other", version: "0.2.0", engines: okEngines },
        }),
        release({
          version: "0.1.0",
          manifest: { id: "hello-plugin", version: "0.0.9", engines: okEngines },
        }),
      ),
    );
    expect(entry.releases.map((r) => r.compatible)).toEqual([false, false]);
  });

  it("makes no exception for a host that reports 0.0.0", () => {
    const entry = entryOf(indexOf(release({ version: "0.1.0", engines: okEngines })), {
      abinest: "0.0.0",
    });
    expect(entry.releases[0]?.compatible).toBe(false);
  });

  it("orders by version even when publish order differs", () => {
    const entry = entryOf(
      indexOf(
        release({ version: "0.1.1", publishedAt: "2026-11-20T00:00:00Z" }),
        release({ version: "0.10.0", publishedAt: "2026-11-19T00:00:00Z" }),
        release({ version: "0.2.0", publishedAt: "2026-11-18T00:00:00Z" }),
      ),
    );
    expect(entry.releases.map((r) => r.version)).toEqual(["0.10.0", "0.2.0", "0.1.1"]);
    expect(entry.latestVersion).toBe("0.10.0");
  });
});

describe("catalog listing", () => {
  const empty = { name: null, description: null, category: null };

  function manifest(version: string, fields: object) {
    return { id: "hello-plugin", version, engines: okEngines, ...fields };
  }

  it("reads the newest stable release even when it is incompatible", () => {
    const entry = entryOf(
      indexOf(
        release({
          version: "0.2.0",
          manifest: manifest("0.2.0", {
            name: "New",
            engines: { abinest: "^99.0.0" },
          }),
        }),
        release({ version: "0.1.0", manifest: manifest("0.1.0", { name: "Old" }) }),
      ),
    );
    expect(entry.latestVersion).toBe("0.1.0");
    expect(entry.listing).toEqual({ ...empty, name: "New" });
  });

  it("reads the fields of a manifest this host cannot parse", () => {
    const entry = entryOf(
      indexOf(
        release({
          version: "0.1.0",
          manifest: manifest("0.1.0", { name: "Hello", category: "hr", future: true }),
        }),
      ),
    );
    expect(entry.releases[0]?.compatible).toBe(false);
    expect(entry.listing).toEqual({ ...empty, name: "Hello", category: "hr" });
  });

  it("ignores prereleases", () => {
    const entry = entryOf(
      indexOf(
        release({
          version: "0.3.0",
          prerelease: true,
          manifest: manifest("0.3.0", { name: "Next" }),
        }),
        release({ version: "0.2.0", manifest: manifest("0.2.0", { name: "Hello" }) }),
      ),
    );
    expect(entry.listing).toEqual({ ...empty, name: "Hello" });
  });

  it("is empty without a stable release", () => {
    const entry = entryOf(
      indexOf(
        release({
          version: "0.3.0",
          prerelease: true,
          manifest: manifest("0.3.0", { name: "Next" }),
        }),
      ),
    );
    expect(entry.listing).toEqual(empty);
  });
});

describe("selectRelease", () => {
  const entry = entryOf(
    indexOf(
      release({ version: "0.3.0", engines: { abinest: "^99.0.0" } }),
      release({ version: "0.2.0", prerelease: true }),
      release({ version: "0.1.0" }),
    ),
  );

  it("selects latestVersion without a version", () => {
    const selection = selectRelease(entry, undefined);
    expect(selection).toMatchObject({ kind: "selected", release: { version: "0.1.0" } });
  });

  it("selects an explicit compatible prerelease", () => {
    expect(selectRelease(entry, "0.2.0")).toMatchObject({
      kind: "selected",
      release: { version: "0.2.0", prerelease: true },
    });
  });

  it("rejects an explicit incompatible version", () => {
    expect(codeThrownBy(() => selectRelease(entry, "0.3.0"))).toBe(ErrorCode.PLUGIN_INCOMPATIBLE);
  });

  it("reports an unknown id or version as not found", () => {
    expect(selectRelease(undefined, undefined)).toEqual({ kind: "not-found" });
    expect(selectRelease(entry, "9.9.9")).toEqual({ kind: "not-found" });
  });

  it("rejects when there is no latest version", () => {
    const none = entryOf(indexOf(release({ version: "0.1.0", engines: { abinest: "^99.0.0" } })));
    expect(codeThrownBy(() => selectRelease(none, undefined))).toBe(ErrorCode.PLUGIN_INCOMPATIBLE);
  });
});

describe("buildCatalog listing files", () => {
  const folder = "listing/hello-plugin";

  function filesOf(listing: unknown) {
    const index = registryIndexSchema.parse({
      formatVersion: 1,
      plugins: {
        "hello-plugin": {
          repository: "abinest/hello-plugin",
          releases: [release({ version: "0.1.0" })],
          listing,
        },
      },
    });
    return entryOf(index).listingFiles;
  }

  it("has no files without a listing", () => {
    expect(entryOf(indexOf(release({ version: "0.1.0" }))).listingFiles).toBeNull();
  });

  it("keeps the paths of a complete listing, screenshots in order", () => {
    expect(
      filesOf({
        version: "0.1.0",
        icon: `${folder}/icon.png`,
        screenshots: [`${folder}/screenshots/02.png`, `${folder}/screenshots/01.webp`],
        changelog: `${folder}/CHANGELOG.md`,
      }),
    ).toEqual({
      version: "0.1.0",
      icon: `${folder}/icon.png`,
      screenshots: [`${folder}/screenshots/02.png`, `${folder}/screenshots/01.webp`],
      changelog: `${folder}/CHANGELOG.md`,
    });
  });

  it("offers only the changelog of a partial listing", () => {
    expect(filesOf({ version: "0.1.0", changelog: `${folder}/CHANGELOG.md` })).toEqual({
      version: "0.1.0",
      icon: null,
      screenshots: [],
      changelog: `${folder}/CHANGELOG.md`,
    });
  });

  it.each([
    ["climbs out of the folder", `${folder}/../../secrets.png`],
    ["ends in a dot segment", `${folder}/..`],
    ["has a single dot segment", `${folder}/./icon.png`],
    ["has an empty segment", `${folder}//icon.png`],
    ["uses a backslash", `${folder}\\..\\icon.png`],
    ["belongs to another plugin", "listing/other-plugin/icon.png"],
    ["is outside the listing folder", "README.md"],
    ["is absolute", `/${folder}/icon.png`],
    ["only names the folder", `${folder}/`],
  ])("ignores a path that %s", (_name, path) => {
    expect(filesOf({ version: "0.1.0", icon: path, screenshots: [path], changelog: path })).toEqual(
      { version: "0.1.0", icon: null, screenshots: [], changelog: null },
    );
  });

  it("drops only the unsafe screenshot", () => {
    expect(
      filesOf({
        version: "0.1.0",
        screenshots: [`${folder}/a.png`, "listing/other-plugin/b.png", `${folder}/c.png`],
      })?.screenshots,
    ).toEqual([`${folder}/a.png`, `${folder}/c.png`]);
  });

  it("still lists the releases when the listing is malformed", () => {
    const index = registryIndexSchema.parse({
      formatVersion: 1,
      plugins: {
        "hello-plugin": {
          repository: "abinest/hello-plugin",
          releases: [release({ version: "0.1.0" })],
          listing: "icon.png",
        },
      },
    });
    const entry = entryOf(index);
    expect(entry.listingFiles).toBeNull();
    expect(entry.latestVersion).toBe("0.1.0");
  });
});
