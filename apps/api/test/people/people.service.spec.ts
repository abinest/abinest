import { peopleSearchResponseSchema } from "@abinest/contracts";

import { PeopleService } from "../../src/people/people.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

function user(id: string, name: string | null, avatarUpdatedAt: Date | null = null) {
  return { id, email: `${id}@example.com`, name, avatarUpdatedAt };
}

describe("PeopleService", () => {
  const prisma = {
    user: { findFirst: jest.fn(), findMany: jest.fn() },
    room: { create: jest.fn() },
    roomParticipant: { findMany: jest.fn(), update: jest.fn() },
  };
  const service = new PeopleService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("matches name or email, excludes the caller, caps and orders results", async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([user("u2", "Ada"), user("u3", null)]);

    const result = await service.search("u1", { search: " ada " });

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {
        id: { not: "u1" },
        OR: [
          { name: { contains: "ada", mode: "insensitive" } },
          { email: { contains: "ada", mode: "insensitive" } },
        ],
      },
      select: { id: true, email: true, name: true, avatarUpdatedAt: true },
      orderBy: [{ name: { sort: "asc", nulls: "last" } }, { email: "asc" }, { id: "asc" }],
      take: 20,
    });
    expect(result.data.map((person) => person.id)).toEqual(["u2", "u3"]);
  });

  it("returns only the exact id match", async () => {
    prisma.user.findFirst.mockResolvedValue(user("u2", "Bora"));

    const result = await service.search("u1", { search: "u2" });

    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: { id: "u2", NOT: { id: "u1" } },
      select: { id: true, email: true, name: true, avatarUpdatedAt: true },
    });
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(result.data).toHaveLength(1);
  });

  it("returns public fields only and writes nothing", async () => {
    const avatarAt = new Date("2026-03-01T00:00:00.000Z");
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.findMany.mockResolvedValue([user("u2", "Ada", avatarAt)]);

    const result = await service.search("u1", { search: "ada" });

    expect(peopleSearchResponseSchema.parse(result)).toEqual({
      data: [
        {
          id: "u2",
          email: "u2@example.com",
          name: "Ada",
          avatarUpdatedAt: "2026-03-01T00:00:00.000Z",
        },
      ],
    });
    expect(prisma.room.create).not.toHaveBeenCalled();
    expect(prisma.roomParticipant.findMany).not.toHaveBeenCalled();
    expect(prisma.roomParticipant.update).not.toHaveBeenCalled();
  });
});
