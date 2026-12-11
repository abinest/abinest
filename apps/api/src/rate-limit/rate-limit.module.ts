import { Module } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";

import { AuthThrottle } from "./auth-throttle.service";
import { createRateLimitStore } from "./rate-limit-store.factory";
import { RATE_LIMIT_STORE } from "./rate-limit.constants";

@Module({
  providers: [
    {
      provide: RATE_LIMIT_STORE,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => createRateLimitStore(config.redisUrl),
    },
    AuthThrottle,
  ],
  exports: [AuthThrottle],
})
export class RateLimitModule {}
