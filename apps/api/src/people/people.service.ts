import { type PeopleSearchQuery, type PeopleSearchResponse } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

import { peopleSearchArgs } from "./people-search";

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
    const { exact, match } = peopleSearchArgs(query.search.trim(), callerId);
    const exactUser = await this.prisma.user.findFirst({ where: exact, select: personSelect });

    const users = exactUser
      ? [exactUser]
      : await this.prisma.user.findMany({ ...match, select: personSelect });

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
