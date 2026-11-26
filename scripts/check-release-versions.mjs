import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const packagesDir = join(rootDir, "packages");

const REGISTRY = "https://npm.pkg.github.com";

function readPackages() {
  return readdirSync(packagesDir)
    .filter((dir) => existsSync(join(packagesDir, dir, "package.json")))
    .sort()
    .map((dir) => ({
      dir,
      manifest: JSON.parse(readFileSync(join(packagesDir, dir, "package.json"), "utf8")),
    }));
}

const args = process.argv.slice(2);
const packages = readPackages();

if (args[0] === "--notes") {
  const lines = packages.map(({ manifest }) => `- \`${manifest.name}@${manifest.version}\``);
  console.log(`## Packages\n\nPublished to ${REGISTRY}:\n\n${lines.join("\n")}`);
  process.exit(0);
}

const tag = args[0] || process.env.TAG || "";
if (!tag) {
  console.error("Usage: node scripts/check-release-versions.mjs <tag> | --notes");
  process.exit(1);
}

const version = tag.replace(/^v/, "");
const problems = [];

for (const { dir, manifest } of packages) {
  const name = manifest.name ?? `packages/${dir}`;
  if (manifest.version !== version) {
    problems.push(`${name}: version ${manifest.version} does not match tag ${version}`);
  }
  if (manifest.private === true) {
    problems.push(`${name}: "private": true prevents publishing`);
  }
  if (manifest.publishConfig?.registry !== REGISTRY) {
    problems.push(`${name}: publishConfig.registry must be ${REGISTRY}`);
  }
  if (!manifest.repository) {
    problems.push(`${name}: missing "repository"`);
  }
}

if (problems.length > 0) {
  console.error(
    `Release check failed for tag ${tag}:\n${problems.map((p) => `  - ${p}`).join("\n")}`,
  );
  process.exit(1);
}

console.log(`All ${packages.length} packages are ready to publish at ${version}.`);
