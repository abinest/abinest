/** Longest base slug before a numeric collision suffix. */
export const SLUG_BASE_MAX_LENGTH = 48;

const TURKISH_LETTERS: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  I: "i",
  İ: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

/**
 * Builds a URL slug from a project name.
 * Turkish letters are mapped before `toLowerCase` so "İ" does not become "i" plus a combining dot.
 * An empty result falls back to `project`.
 */
export function slugifyProjectName(name: string): string {
  const transliterated = name.replace(
    /[çÇğĞıIİöÖşŞüÜ]/g,
    (letter) => TURKISH_LETTERS[letter] ?? letter,
  );
  const slug = transliterated
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, SLUG_BASE_MAX_LENGTH)
    .replace(/-+$/g, "");

  return slug.length > 0 ? slug : "project";
}
