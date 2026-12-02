import { SetMetadata } from "@nestjs/common";

export const ALLOW_EXPIRED_PASSWORD_KEY = "allowExpiredPassword";

/** Endpoints a user with an expired password still needs: reading themselves and changing the password. */
export const AllowExpiredPassword = () => SetMetadata(ALLOW_EXPIRED_PASSWORD_KEY, true);
