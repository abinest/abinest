import { SetMetadata } from "@nestjs/common";

export const SKIP_CSRF_KEY = "skipCsrf";

/** Only for callers that cannot hold the CSRF cookie and authenticate the request another way. */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
