import { type AuthUser } from "@abinest/contracts";
import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { CallsService } from "./calls.service";
import { AcceptCallDto } from "./dto/accept-call.dto";
import { JoinCallDto } from "./dto/join-call.dto";
import { StartCallDto } from "./dto/start-call.dto";

@Controller()
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  @Get("calls/live")
  listLive(@CurrentUser() user: AuthUser) {
    return this.calls.listLive(user.userId);
  }

  @Post("rooms/:roomId/calls")
  start(
    @CurrentUser() user: AuthUser,
    @Param("roomId") roomId: string,
    @Body() _dto: StartCallDto,
  ) {
    return this.calls.start(user.userId, roomId);
  }

  @Post("calls/:id/accept")
  @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: AcceptCallDto) {
    return this.calls.accept(user.userId, id, dto);
  }

  @Post("calls/:id/join")
  @HttpCode(200)
  join(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: JoinCallDto) {
    return this.calls.join(user.userId, id, dto);
  }

  @Post("calls/:id/decline")
  @HttpCode(200)
  decline(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.calls.decline(user.userId, id);
  }

  @Post("calls/:id/hangup")
  @HttpCode(200)
  hangUp(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.calls.hangUp(user.userId, id);
  }
}
