import { type UserRole } from "@abinest/contracts";
import { SetMetadata } from "@nestjs/common";

export const ROLES_KEY = "roles";

/**
 * Restricts a route to platform-level user roles (`USER` / `ADMIN`).
 * Higher ranks satisfy lower ones (ADMIN covers USER).
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
