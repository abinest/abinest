import {
  type JoinToken,
  type JoinTokenStatus,
  type MembershipRole,
  type Project,
  type ProjectMember,
} from "@abinest/contracts";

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

export interface JoinTokenRow {
  id: string;
  token: string;
  expiresAt: Date | null;
  createdAt: Date;
}

export function toJoinToken(
  row: JoinTokenRow,
  expiresAt: Date | null,
  status: JoinTokenStatus,
): JoinToken {
  return {
    id: row.id,
    token: row.token,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    status,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface ProjectMemberRow {
  userId: string;
  role: MembershipRole;
  user: { email: string; name: string | null };
}

export function toProjectMember(row: ProjectMemberRow): ProjectMember {
  return {
    userId: row.userId,
    email: row.user.email,
    name: row.user.name,
    role: row.role,
  };
}
