import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { AppConfigService } from "../../src/config/app-config.service";
import { AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { RateLimitModule } from "../../src/rate-limit/rate-limit.module";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";

@Global()
@Module({
  providers: [
    { provide: AppConfigService, useValue: { redisUrl: undefined } },
    { provide: SystemSettingsService, useValue: {} },
  ],
  exports: [AppConfigService, SystemSettingsService],
})
class FakeGlobalsModule {}

describe("RateLimitModule", () => {
  it("provides the throttle from the global config and settings", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [FakeGlobalsModule, RateLimitModule],
    }).compile();

    expect(moduleRef.get(AuthThrottle)).toBeInstanceOf(AuthThrottle);
    await moduleRef.close();
  });
});
