import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";

import { SEED_STEPS } from "./seed.constants";
import { type RuntimeSeed } from "./seed.types";

/** Runs registered seed steps in order during startup, before the process accepts traffic. */
@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(@Inject(SEED_STEPS) private readonly steps: readonly RuntimeSeed[]) {}

  async onModuleInit(): Promise<void> {
    for (const step of this.steps) {
      this.logger.log(`Running seed step ${step.name}`);
      await step.run();
    }
  }
}
