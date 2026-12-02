import { type AuthUser } from "@abinest/contracts";
import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";

import { AuthService } from "./auth.service";
import { AllowUnverified } from "./decorators/allow-unverified.decorator";
import { CurrentUser } from "./decorators/current-user.decorator";
import { ConfirmEmailVerificationDto } from "./dto/confirm-email-verification.dto";

@Controller("verification")
export class VerificationController {
  constructor(private readonly auth: AuthService) {}

  @AllowUnverified()
  @HttpCode(HttpStatus.OK)
  @Post("email/confirm")
  confirmEmail(@CurrentUser() user: AuthUser, @Body() dto: ConfirmEmailVerificationDto) {
    return this.auth.confirmEmailVerification(user.userId, dto.code);
  }

  @AllowUnverified()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post("email/resend")
  async resendEmail(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.resendEmailVerification(user.userId);
  }
}
