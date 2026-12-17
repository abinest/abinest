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
  it("reads only the api version", () => {
    expect(readHostVersions()).toEqual({
      abinest: versionOf(join(__dirname, "../../package.json")),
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
