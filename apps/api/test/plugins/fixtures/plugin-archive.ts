import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

/** Tar type flags used by the fixtures. */
export const TarType = {
  File: "0",
  Link: "1",
  SymbolicLink: "2",
  Directory: "5",
} as const;

export interface TarEntryInput {
  path: string;
  type?: (typeof TarType)[keyof typeof TarType];
  body?: string;
  linkname?: string;
}

const BLOCK = 512;

/**
 * Writes raw ustar headers so a fixture can hold entries that real packers refuse to produce
 * (`..` paths, absolute paths, links). Always gzipped, like `abinest pack` output.
 */
export function buildArchive(entries: TarEntryInput[]): Buffer {
  const blocks: Buffer[] = [];
  for (const entry of entries) {
    const type = entry.type ?? TarType.File;
    const body = Buffer.from(type === TarType.File ? (entry.body ?? "") : "");
    blocks.push(header(entry.path, type, body.length, entry.linkname ?? ""));
    if (body.length > 0) {
      blocks.push(body, Buffer.alloc((BLOCK - (body.length % BLOCK)) % BLOCK));
    }
  }
  blocks.push(Buffer.alloc(BLOCK * 2));
  return gzipSync(Buffer.concat(blocks));
}

function header(path: string, type: string, size: number, linkname: string): Buffer {
  const block = Buffer.alloc(BLOCK);
  block.write(path, 0, 100, "utf8");
  block.write(octal(type === TarType.Directory ? 0o755 : 0o644, 8), 100, "ascii");
  block.write(octal(0, 8), 108, "ascii");
  block.write(octal(0, 8), 116, "ascii");
  block.write(octal(size, 12), 124, "ascii");
  block.write(octal(0, 12), 136, "ascii");
  block.write(" ".repeat(8), 148, "ascii");
  block.write(type, 156, "ascii");
  block.write(linkname, 157, 100, "utf8");
  block.write("ustar\u000000", 257, "ascii");

  let sum = 0;
  for (const byte of block) {
    sum += byte;
  }
  block.write(`${sum.toString(8).padStart(6, "0")}\u0000 `, 148, "ascii");
  return block;
}

function octal(value: number, width: number): string {
  return `${value.toString(8).padStart(width - 1, "0")}\u0000`;
}

export function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function checksumLine(bytes: Buffer, archiveName: string): string {
  return `${sha256(bytes)}  ${archiveName}\n`;
}

export function manifestJson(id: string, version: string): string {
  return JSON.stringify({ id, version, engines: { core: "^0.1.0", sdk: "^0.1.0" } });
}

/** A valid plugin archive in the layout `abinest pack` produces. */
export function validPluginArchive(id = "hello-plugin", version = "0.1.0"): Buffer {
  return buildArchive([
    { path: "dist/index.js", body: "export default { start() {} };\n" },
    { path: "plugin.json", body: manifestJson(id, version) },
  ]);
}

/** Archives that must be rejected, keyed by what is wrong with them. */
export function invalidPluginArchives(
  id = "hello-plugin",
  version = "0.1.0",
): Record<string, Buffer> {
  const manifest = { path: "plugin.json", body: manifestJson(id, version) };
  return {
    traversal: buildArchive([manifest, { path: "../evil.js", body: "x" }]),
    nestedTraversal: buildArchive([manifest, { path: "dist/../../evil.js", body: "x" }]),
    absolute: buildArchive([manifest, { path: "/tmp/evil.js", body: "x" }]),
    symlink: buildArchive([
      manifest,
      { path: "dist/link.js", type: TarType.SymbolicLink, linkname: "/etc/passwd" },
    ]),
    hardLink: buildArchive([
      manifest,
      { path: "dist/link.js", type: TarType.Link, linkname: "plugin.json" },
    ]),
    missingManifest: buildArchive([{ path: "dist/index.js", body: "x" }]),
    nestedManifestOnly: buildArchive([{ path: "dist/plugin.json", body: manifest.body }]),
    mismatchedVersion: buildArchive([{ path: "plugin.json", body: manifestJson(id, "0.0.9") }]),
    invalidManifest: buildArchive([{ path: "plugin.json", body: "{ not json" }]),
    notGzip: Buffer.from("this is not a tarball"),
  };
}
