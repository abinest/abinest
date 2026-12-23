import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

const tag = process.argv[2] || process.env.TAG || "";
if (!tag) {
  console.error("Usage: node scripts/extract-changelog.mjs <tag>");
  process.exit(1);
}

const version = tag.replace(/^v/, "");
if (!/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(version)) {
  console.error(`Unsupported tag/version: ${tag}`);
  process.exit(1);
}

/** Candidates in priority order (Changesets writes per-package CHANGELOG.md). */
const candidates = [
  "CHANGELOG.md",
  "apps/api/CHANGELOG.md",
  "apps/panel/CHANGELOG.md",
  "packages/contracts/CHANGELOG.md",
  "packages/logger/CHANGELOG.md",
  "packages/plugin-sdk-server/CHANGELOG.md",
  "packages/plugin-sdk-panel/CHANGELOG.md",
  "packages/cli/CHANGELOG.md",
  "packages/api-baseline/CHANGELOG.md",
];

/** Changesets writes this for packages bumped only because they share a fixed group. */
const NO_CHANGES_BODY = "No changes in this release.";

/**
 * Extract the body under `## 1.2.3` / `## [1.2.3]` / `## v1.2.3` until the next `## ` heading.
 */
function extractSection(markdown, ver) {
  const escaped = ver.replace(/\./g, "\\.");
  // Keep the header on one line — do not let `\s` swallow following notes.
  const headerRe = new RegExp(
    `^##[ \\t]+\\[?v?${escaped}\\]?(?:[ \\t]+[-–—][^\\n]*)?[ \\t]*$`,
    "m",
  );
  const match = headerRe.exec(markdown);
  if (!match) {
    return null;
  }

  const start = match.index + match[0].length;
  const rest = markdown.slice(start);
  const next = rest.search(/^##[ \t]+/m);
  return (next === -1 ? rest : rest.slice(0, next)).trim();
}

const sections = [];

for (const relative of candidates) {
  const absolute = join(rootDir, relative);
  if (!existsSync(absolute)) {
    continue;
  }

  const body = extractSection(readFileSync(absolute, "utf8"), version);
  if (!body || body === NO_CHANGES_BODY) {
    continue;
  }

  sections.push({ file: relative, body });
}

if (sections.length === 0) {
  console.error(
    `No changelog entry for ${version} (tag ${tag}). ` +
      `Add a "## ${version}" section to CHANGELOG.md (or a package CHANGELOG.md).`,
  );
  process.exit(1);
}

// Prefer root CHANGELOG; otherwise use the first package hit (fixed versions share notes).
const primary = sections[0];
let notes = primary.body;

if (primary.file !== "CHANGELOG.md" && sections.length > 1) {
  // Deduplicate identical package notes; if they differ, list each package.
  const unique = new Map(sections.map((s) => [s.body, s]));
  if (unique.size === 1) {
    notes = primary.body;
  } else {
    notes = sections
      .map((s) => {
        const label = s.file.replace(/\/CHANGELOG\.md$/, "").replace(/^CHANGELOG\.md$/, "root");
        return `### ${label}\n\n${s.body}`;
      })
      .join("\n\n");
  }
}

const outPath = join(rootDir, "release-notes.md");
writeFileSync(outPath, `${notes}\n`, "utf8");
console.log(`Wrote release notes for ${tag} from ${primary.file} → ${outPath}`);
