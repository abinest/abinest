import { Module, forwardRef } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import { ImageProcessModule } from "../image-process/image-process.module";
import { RateLimitModule } from "../rate-limit/rate-limit.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { AuthAvatarController } from "./auth-avatar.controller";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { EmailCodeService } from "./email-code.service";
import { CsrfGuard } from "./guards/csrf.guard";
import { RolesGuard } from "./guards/roles.guard";
import { SessionGuard } from "./guards/session.guard";
import { PasswordHasher } from "./password-hasher.service";
import { SessionService } from "./session.service";
import { VerificationController } from "./verification.controller";

@Module({
  imports: [ImageProcessModule, RateLimitModule, forwardRef(() => RealtimeModule)],
  controllers: [AuthController, AuthAvatarController, VerificationController],
  providers: [
    AuthService,
    EmailCodeService,
    PasswordHasher,
    SessionService,
    // Order: CSRF on mutations, then session auth, then roles.
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [SessionService, AuthService, EmailCodeService, PasswordHasher],
})
export class AuthModule {}
