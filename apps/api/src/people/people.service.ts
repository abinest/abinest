import { type PeopleSearchQuery, type PeopleSearchResponse } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

const PEOPLE_SEARCH_LIMIT = 20;

const personSelect = {
  id: true,
  email: true,
  name: true,
  avatarUpdatedAt: true,
} as const;

@Injectable()
export class PeopleService {
  constructor(private readonly prisma: PrismaService) {}

  async search(callerId: string, query: PeopleSearchQuery): Promise<PeopleSearchResponse> {
    const search = query.search.trim();
    const exact = await this.prisma.user.findFirst({
      where: { id: search, NOT: { id: callerId } },
      select: personSelect,
    });

    const users = exact
      ? [exact]
      : await this.prisma.user.findMany({
          where: {
            id: { not: callerId },
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          },
          select: personSelect,
          orderBy: [{ name: { sort: "asc", nulls: "last" } }, { email: "asc" }, { id: "asc" }],
          take: PEOPLE_SEARCH_LIMIT,
        });

    return {
      data: users.map((user) => ({
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUpdatedAt: user.avatarUpdatedAt?.toISOString() ?? null,
      })),
    };
  }
}
