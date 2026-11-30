import { ErrorCode } from "@abinest/contracts";
import { Body, Controller, Headers, HttpCode, Inject, Logger, Post } from "@nestjs/common";

import { Public } from "../auth/decorators/public.decorator";
import { SkipCsrf } from "../auth/decorators/skip-csrf.decorator";
import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";

import { CallsService } from "./calls.service";
import { LIVEKIT_CLIENT, type LiveKitClient, type MediaWebhookEvent } from "./livekit.client";

@Controller()
export class CallsWebhookController {
  private readonly logger = new Logger(CallsWebhookController.name);

  constructor(
    private readonly calls: CallsService,
    private readonly config: AppConfigService,
    @Inject(LIVEKIT_CLIENT) private readonly liveKit: LiveKitClient,
  ) {}

  // LiveKit has no session or CSRF cookie; the signature over the raw body authenticates it.
  @Public()
  @SkipCsrf()
  @Post("calls/livekit/webhook")
  @HttpCode(200)
  async receive(
    @Body() body: unknown,
    @Headers("authorization") authorization: string | undefined,
  ): Promise<void> {
    if (!this.config.callsConfigured) {
      throw new AppException(ErrorCode.NOT_FOUND, { status: 404 });
    }
    await this.calls.handleMediaEvent(await this.verify(body, authorization));
  }

  private async verify(
    body: unknown,
    authorization: string | undefined,
  ): Promise<MediaWebhookEvent> {
    // Anything but the raw bytes means another content type was parsed, so nothing can be checked.
    if (Buffer.isBuffer(body)) {
      try {
        return await this.liveKit.receiveWebhook(body.toString("utf8"), authorization);
      } catch (error) {
        this.logger.warn({ error }, "Rejected a LiveKit webhook");
      }
    }
    throw new AppException(ErrorCode.UNAUTHORIZED, {
      status: 401,
      detail: "Invalid webhook signature.",
    });
  }
}
