import { type AdminUser } from "@abinest/contracts";

import { type Prisma } from "../generated/prisma/client";

export const userPublicSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  emailVerified: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUserRow = Prisma.UserGetPayload<{ select: typeof userPublicSelect }>;

/** Serializes a user row without secrets. Dates are ISO strings. */
export function toAdminUser(row: PublicUserRow): AdminUser {
  if (row.role !== "USER" && row.role !== "ADMIN") {
    throw new Error("BOT accounts are not admin-visible");
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    emailVerified: row.emailVerified,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
