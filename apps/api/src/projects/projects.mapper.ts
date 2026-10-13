import { type MembershipRole, type Project } from "@app/contracts";

export interface ProjectRow {
  id: string;
  name: string;
  description: string | null;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
  memberships: { role: MembershipRole }[];
}

/** Serializes a project with the caller's membership role. Dates are ISO strings. */
export function toProject(row: ProjectRow): Project {
  const membershipRole = row.memberships[0].role;

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    slug: row.slug,
    membershipRole,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
