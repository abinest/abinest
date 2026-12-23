import { posix, relative, sep } from "node:path";

export function toPosix(path: string): string {
  return path.split(sep).join(posix.sep);
}

/** The specifier that imports a declaration file from a module in `fromDir`. */
export function toImportPath(fromDir: string, declarationFile: string): string {
  const path = toPosix(relative(fromDir, declarationFile)).replace(/\.d\.ts$/, ".js");
  return path.startsWith("../") ? path : `./${path}`;
}
