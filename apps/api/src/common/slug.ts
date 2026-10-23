/** Longest base slug before a numeric collision suffix. */
export const SLUG_BASE_MAX_LENGTH = 48;

/** Panel create-screen segment. Generated slugs must not take this value. */
export const RESERVED_SLUGS = new Set(["new", "order"]);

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
 * Builds a URL slug from a display name.
 * Turkish letters are mapped before `toLowerCase` so "İ" does not become "i" plus a combining dot.
 * An empty result falls back to `fallback`.
 */
export function slugifyName(name: string, fallback: string): string {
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

  return slug.length > 0 ? slug : fallback;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Picks the first free slug from `base`, then `base-2`, `base-3`, ... */
export function allocateSlug(base: string, existing: Iterable<string>): string {
  const pattern = new RegExp(`^${escapeRegExp(base)}(?:-(\\d+))?$`);
  const taken = new Set<string>();
  if (RESERVED_SLUGS.has(base)) {
    taken.add(base);
  }
  for (const slug of existing) {
    if (pattern.test(slug)) {
      taken.add(slug);
    }
  }

  if (!taken.has(base)) {
    return base;
  }

  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
