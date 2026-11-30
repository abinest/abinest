import { readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const COMPRESSIBLE_EXTENSIONS = new Set([".html", ".js", ".css", ".svg", ".json"]);
const MIN_BYTES = 256;

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

/** Writes `.br` and `.gz` siblings and returns the paths of the files it compressed. */
export async function precompress(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const candidates = entries
    .filter((entry) => entry.isFile() && COMPRESSIBLE_EXTENSIONS.has(extname(entry.name)))
    .map((entry) => join(entry.parentPath, entry.name));

  const compressed = await Promise.all(
    candidates.map(async (path) => {
      const source = await readFile(path);
      if (source.byteLength < MIN_BYTES) {
        return undefined;
      }
      const [br, gz] = await Promise.all([
        brotli(source, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: source.byteLength } }),
        gzipAsync(source, { level: constants.Z_BEST_COMPRESSION }),
      ]);
      await Promise.all([writeFile(`${path}.br`, br), writeFile(`${path}.gz`, gz)]);
      return path;
    }),
  );

  return compressed.filter((path) => path !== undefined);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL("../dist", import.meta.url));
  const compressed = await precompress(dist);
  process.stdout.write(`precompress: ${compressed.length} files in ${dist}\n`);
}
