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
export declare const DEFAULT_PAGE_LIMIT = 20;
/** Smallest accepted `limit`. */
export declare const MIN_PAGE_LIMIT = 1;
/** Upper bound protecting the API from unbounded page sizes. */
export declare const MAX_PAGE_LIMIT = 100;
export declare const sortDirectionSchema: z.ZodEnum<{
    asc: "asc";
    desc: "desc";
}>;
export type SortDirection = z.infer<typeof sortDirectionSchema>;
/** A single parsed sort instruction, e.g. `{ field: "createdAt", direction: "desc" }`. */
export interface SortItem<TField extends string = string> {
    field: TField;
    direction: SortDirection;
}
export interface SortSchemaOptions<TField extends string> {
    /** Whitelist of sortable fields; omit to accept any field name. */
    allowedFields?: readonly TField[];
}
/**
 * Builds a schema that turns a comma-separated `?sort=` string into an ordered
 * `SortItem[]`. Direction defaults to `asc`; an unknown field (when an allowlist
 * is given) or a malformed token fails validation.
 */
export declare function createSortSchema<TField extends string = string>(options?: SortSchemaOptions<TField>): z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<SortItem<TField>[], string | undefined>>;
/**
 * Default filter shape produced by `?filter[field]=value` (parsed by the query
 * parser into an object of string values). Endpoints should pass a stricter,
 * typed filter schema to `createCursorQuerySchema` when the fields are known.
 */
export declare const defaultFilterSchema: z.ZodRecord<z.ZodString, z.ZodString>;
export interface CursorQueryOptions<TSortField extends string, TFilter extends z.ZodTypeAny> {
    /** Sortable fields; when set, `?sort=` is restricted to these. */
    sortableFields?: readonly TSortField[];
    /** Endpoint-specific filter schema; defaults to `Record<string, string>`. */
    filter?: TFilter;
    defaultLimit?: number;
    maxLimit?: number;
}
/** `?limit=` coerced from the query string and clamped to safe bounds. */
export declare function createLimitSchema(options?: {
    defaultLimit?: number;
    maxLimit?: number;
}): z.ZodDefault<z.ZodCoercedNumber<unknown>>;
/** Opaque cursor pointing at the last item of the previous page. */
export declare const cursorSchema: z.ZodString;
/**
 * Builds the standard list query schema: `{ limit, cursor?, sort, filter }`.
 * Wrap the result with `createZodDto` for a `@Query()` DTO on the controller.
 */
export declare function createCursorQuerySchema<TSortField extends string = string, TFilter extends z.ZodTypeAny = typeof defaultFilterSchema>(options?: CursorQueryOptions<TSortField, TFilter>): z.ZodObject<{
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    sort: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<SortItem<TSortField>[], string | undefined>>;
    filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>> | z.ZodOptional<TFilter>;
}, z.core.$strip>;
/** Query shape produced by the default (unconstrained) `createCursorQuerySchema`. */
export type CursorQuery = z.infer<ReturnType<typeof createCursorQuerySchema>>;
/** Uniform response envelope for every cursor-paginated list endpoint. */
export interface CursorPage<TItem> {
    data: TItem[];
    /** Cursor to fetch the next page, or `null` when the list is exhausted. */
    nextCursor: string | null;
    hasMore: boolean;
}
/** Builds the response envelope schema for a given item schema. */
export declare function createCursorPageSchema<TItem extends z.ZodTypeAny>(itemSchema: TItem): z.ZodObject<{
    data: z.ZodArray<TItem>;
    nextCursor: z.ZodNullable<z.ZodString>;
    hasMore: z.ZodBoolean;
}, z.core.$strip>;
/**
 * Assembles a `CursorPage` from rows fetched with the "limit + 1" technique:
 * query one extra row to detect `hasMore`, then derive `nextCursor` from the
 * last returned item. Framework-agnostic so services can reuse it directly.
 */
export declare function buildCursorPage<T>(rows: readonly T[], limit: number, getCursor: (row: T) => string): CursorPage<T>;
