import { Module } from "@nestjs/common";

import { SEED_STEPS } from "./seed.constants";
import { SeedService } from "./seed.service";
import { type RuntimeSeed } from "./seed.types";
import { SystemAdminSeed } from "./system-admin.seed";

/**
 * Startup seeds. Add a step by providing it and appending it to the factory array.
 * Order in that array is the execution order.
 */
@Module({
  providers: [
    SystemAdminSeed,
    {
      provide: SEED_STEPS,
      inject: [SystemAdminSeed],
      useFactory: (systemAdmin: SystemAdminSeed): RuntimeSeed[] => [systemAdmin],
    },
    SeedService,
  ],
})
export class SeedModule {}
