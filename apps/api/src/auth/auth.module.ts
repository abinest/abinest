import { Module, forwardRef } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import { ImageProcessModule } from "../image-process/image-process.module";
import { PreferencesModule } from "../preferences/preferences.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { AuthAvatarController } from "./auth-avatar.controller";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { CsrfGuard } from "./guards/csrf.guard";
import { RolesGuard } from "./guards/roles.guard";
import { SessionGuard } from "./guards/session.guard";
import { SessionService } from "./session.service";

@Module({
  imports: [ImageProcessModule, PreferencesModule, forwardRef(() => RealtimeModule)],
  controllers: [AuthController, AuthAvatarController],
  providers: [
    AuthService,
    SessionService,
    // Order: CSRF on mutations, then session auth, then roles.
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [SessionService, AuthService],
})
export class AuthModule {}
