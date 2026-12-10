import { type Prisma } from "../generated/prisma/client";

const PEOPLE_SEARCH_LIMIT = 20;

/**
 * Query arguments for a person search: `exact` finds a user whose id equals the search, `match`
 * lists users whose name or email contains it. Shared by people search and plugin user search.
 */
export function peopleSearchArgs(search: string, excludeId?: string) {
  return {
    exact: excludeId === undefined ? { id: search } : { id: search, NOT: { id: excludeId } },
    match: {
      where: {
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ],
      },
      orderBy: [{ name: { sort: "asc", nulls: "last" } }, { email: "asc" }, { id: "asc" }],
      take: PEOPLE_SEARCH_LIMIT,
    },
  } satisfies { exact: Prisma.UserWhereInput; match: Prisma.UserFindManyArgs };
}
