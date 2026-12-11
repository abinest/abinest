import { type AppConfigService } from "../../src/config/app-config.service";
import { AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";
import { mockDeriveKey } from "../config/mock-derive-key";
import { fakeAccessSettings } from "../system-settings/access-settings.fake";

export function testThrottle(): AuthThrottle {
  return new AuthThrottle(new MemoryRateLimitStore(), fakeAccessSettings(), {
    deriveKey: mockDeriveKey("test-secret"),
  } as AppConfigService);
}
