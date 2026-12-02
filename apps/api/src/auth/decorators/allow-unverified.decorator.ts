import { SetMetadata } from "@nestjs/common";

export const ALLOW_UNVERIFIED_KEY = "allowUnverified";

/** Endpoints a user with a pending email verification still needs: reading themselves and verifying. */
export const AllowUnverified = () => SetMetadata(ALLOW_UNVERIFIED_KEY, true);
