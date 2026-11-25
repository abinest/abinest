import { z } from "zod";

/**
 * Generic list contract shared by every paginated endpoint: cursor-based
 * pagination plus a uniform sort (`?sort=field:asc|desc`) and filter
 * (`?filter[field]=value`) convention.
 *
 * Zod-first: query params arrive as strings and are parsed/validated here into
 * typed shapes, so both the API (via `createZodDto`) and clients rely on the
 * same single source of truth. Endpoints compose these factories with their own
 * sortable-field allowlist and filter schema instead of redefining the envelope.
 */

/** Default number of items returned when `limit` is omitted. */
export const DEFAULT_PAGE_LIMIT = 20;
/** Smallest accepted `limit`. */
export const MIN_PAGE_LIMIT = 1;
/** Upper bound protecting the API from unbounded page sizes. */
export const MAX_PAGE_LIMIT = 100;

// --- Sort ---

export const sortDirectionSchema = z.enum(["asc", "desc"]);

export type SortDirection = z.infer<typeof sortDirectionSchema>;

/** A single parsed sort instruction, e.g. `{ field: "createdAt", direction: "desc" }`. */
export interface SortItem<TField extends string = string> {
  field: TField;
  direction: SortDirection;
}

/** Matches `field` or `field:asc` / `field:desc` (dotted paths allowed). */
const SORT_TOKEN_PATTERN = /^(?<field>[A-Za-z0-9_.]+)(?::(?<direction>asc|desc))?$/;

export interface SortSchemaOptions<TField extends string> {
  /** Whitelist of sortable fields; omit to accept any field name. */
  allowedFields?: readonly TField[];
}

/**
 * Builds a schema that turns a comma-separated `?sort=` string into an ordered
 * `SortItem[]`. Direction defaults to `asc`; an unknown field (when an allowlist
 * is given) or a malformed token fails validation.
 */
export function createSortSchema<TField extends string = string>(
  options: SortSchemaOptions<TField> = {},
) {
  const { allowedFields } = options;
  const allowed = allowedFields ? new Set<string>(allowedFields) : null;

  return z
    .string()
    .optional()
    .transform((raw, ctx): SortItem<TField>[] => {
      if (!raw) {
        return [];
      }

      const items: SortItem<TField>[] = [];
      for (const token of raw.split(",")) {
        const trimmed = token.trim();
        if (!trimmed) {
          continue;
        }

        const match = SORT_TOKEN_PATTERN.exec(trimmed);
        if (!match?.groups) {
          ctx.addIssue({
            code: "custom",
            message: `Invalid sort expression "${trimmed}". Expected "field" or "field:asc|desc".`,
          });
          continue;
        }

        const field = match.groups.field as TField;
        const direction = (match.groups.direction ?? "asc") as SortDirection;
        if (allowed && !allowed.has(field)) {
          ctx.addIssue({
            code: "custom",
            message: `Sorting by "${field}" is not allowed.`,
          });
          continue;
        }

        items.push({ field, direction });
      }

      return items;
    });
}

// --- Filter ---

/**
 * Default filter shape produced by `?filter[field]=value` (parsed by the query
 * parser into an object of string values). Endpoints should pass a stricter,
 * typed filter schema to `createCursorQuerySchema` when the fields are known.
 */
export const defaultFilterSchema = z.record(z.string(), z.string());

// --- Query (request) ---

export interface CursorQueryOptions<TSortField extends string, TFilter extends z.ZodTypeAny> {
  /** Sortable fields; when set, `?sort=` is restricted to these. */
  sortableFields?: readonly TSortField[];
  /** Endpoint-specific filter schema; defaults to `Record<string, string>`. */
  filter?: TFilter;
  defaultLimit?: number;
  maxLimit?: number;
}

/** `?limit=` coerced from the query string and clamped to safe bounds. */
export function createLimitSchema(options: { defaultLimit?: number; maxLimit?: number } = {}) {
  const { defaultLimit = DEFAULT_PAGE_LIMIT, maxLimit = MAX_PAGE_LIMIT } = options;
  return z.coerce.number().int().min(MIN_PAGE_LIMIT).max(maxLimit).default(defaultLimit);
}

/** Opaque cursor pointing at the last item of the previous page. */
export const cursorSchema = z.string().min(1);

/**
 * Builds the standard list query schema: `{ limit, cursor?, sort, filter }`.
 * Wrap the result with `createZodDto` for a `@Query()` DTO on the controller.
 */
export function createCursorQuerySchema<
  TSortField extends string = string,
  TFilter extends z.ZodTypeAny = typeof defaultFilterSchema,
>(options: CursorQueryOptions<TSortField, TFilter> = {}) {
  const { sortableFields, filter, defaultLimit, maxLimit } = options;

  return z.object({
    limit: createLimitSchema({ defaultLimit, maxLimit }),
    cursor: cursorSchema.optional(),
    sort: createSortSchema({ allowedFields: sortableFields }),
    filter: (filter ?? defaultFilterSchema).optional(),
  });
}

/** Query shape produced by the default (unconstrained) `createCursorQuerySchema`. */
export type CursorQuery = z.infer<ReturnType<typeof createCursorQuerySchema>>;

// --- Page (response) ---

/** Uniform response envelope for every cursor-paginated list endpoint. */
export interface CursorPage<TItem> {
  data: TItem[];
  /** Cursor to fetch the next page, or `null` when the list is exhausted. */
  nextCursor: string | null;
  hasMore: boolean;
}

/** Builds the response envelope schema for a given item schema. */
export function createCursorPageSchema<TItem extends z.ZodTypeAny>(itemSchema: TItem) {
  return z.object({
    data: z.array(itemSchema),
    nextCursor: z.string().nullable(),
    hasMore: z.boolean(),
  });
}

/**
 * Assembles a `CursorPage` from rows fetched with the "limit + 1" technique:
 * query one extra row to detect `hasMore`, then derive `nextCursor` from the
 * last returned item. Framework-agnostic so services can reuse it directly.
 */
export function buildCursorPage<T>(
  rows: readonly T[],
  limit: number,
  getCursor: (row: T) => string,
): CursorPage<T> {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : [...rows];
  const last = data.at(-1);
  const nextCursor = hasMore && last !== undefined ? getCursor(last) : null;

  return { data, nextCursor, hasMore };
}
