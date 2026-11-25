import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  findPackageRoot,
  findPackageVersion,
  readHostVersions,
} from "../../src/plugins/host-versions";

function versionOf(path: string): string {
  return (JSON.parse(readFileSync(path, "utf8")) as { version: string }).version;
}

describe("readHostVersions", () => {
  it("reads the api and installed SDK versions", () => {
    const root = join(__dirname, "../../../..");
    expect(readHostVersions()).toEqual({
      core: versionOf(join(root, "apps/api/package.json")),
      sdk: versionOf(join(root, "packages/plugin-sdk-server/package.json")),
    });
  });

  it("throws when no package.json with that name is above the directory", () => {
    expect(() => findPackageVersion(__dirname, "@abinest/does-not-exist")).toThrow(
      /package\.json for @abinest\/does-not-exist not found/,
    );
  });
});

describe("findPackageRoot", () => {
  const apiRoot = join(__dirname, "../..");

  it("finds the api package root from a nested directory", () => {
    expect(findPackageRoot(join(apiRoot, "src/plugins/worker"), "@abinest/api")).toBe(apiRoot);
  });

  it("matches the version lookup for the same package", () => {
    expect(findPackageVersion(apiRoot, "@abinest/api")).toBe(
      versionOf(join(apiRoot, "package.json")),
    );
  });

  it("throws when no package.json with that name is above the directory", () => {
    expect(() => findPackageRoot(__dirname, "@abinest/does-not-exist")).toThrow(
      /package\.json for @abinest\/does-not-exist not found/,
    );
  });
});
