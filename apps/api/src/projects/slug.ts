import { slugifyName } from "../common/slug";

export { SLUG_BASE_MAX_LENGTH } from "../common/slug";

/** Builds a URL slug from a project name. Empty input falls back to `project`. */
export function slugifyProjectName(name: string): string {
  return slugifyName(name, "project");
}
