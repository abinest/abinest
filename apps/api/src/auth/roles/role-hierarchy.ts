import { type UserRole } from "@abinest/contracts";

/** Platform ADMIN covers USER; exact match otherwise. */
const USER_ROLE_RANK: Record<UserRole, number> = {
  ADMIN: 2,
  USER: 1,
};

/**
 * Returns true when `actual` meets at least one of `required` at equal-or-higher rank.
 * Empty `required` means no role restriction.
 */
export function hasRequiredUserRole(actual: UserRole, required: readonly UserRole[]): boolean {
  if (required.length === 0) {
    return true;
  }
  const actualRank = USER_ROLE_RANK[actual];
  return required.some((role) => actualRank >= USER_ROLE_RANK[role]);
}
