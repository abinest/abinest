import { type AuthUser, markRoomReadSchema } from "@abinest/contracts";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { AddRoomParticipantDto } from "./dto/add-room-participant.dto";
import { CreateGroupRoomDto } from "./dto/create-group-room.dto";
import { DirectoryQueryDto } from "./dto/directory-query.dto";
import { HideRoomDto } from "./dto/hide-room.dto";
import { ListMentionCandidatesDto } from "./dto/list-mention-candidates.dto";
import { MuteRoomDto } from "./dto/mute-room.dto";
import { OpenPrivateRoomParamsDto } from "./dto/open-private-room.dto";
import { RenameGroupRoomDto } from "./dto/rename-group-room.dto";
import { RoomsService } from "./rooms.service";

@Controller()
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get("directory")
  directory(@CurrentUser() user: AuthUser, @Query() query: DirectoryQueryDto) {
    return this.rooms.directory(user.userId, query);
  }

  @Put("rooms/private/:userId")
  openPrivate(@CurrentUser() user: AuthUser, @Param() params: OpenPrivateRoomParamsDto) {
    return this.rooms.openPrivate(user.userId, params.userId);
  }

  @Post("rooms/group")
  createGroup(@CurrentUser() user: AuthUser, @Body() dto: CreateGroupRoomDto) {
    return this.rooms.createGroup(user.userId, dto);
  }

  @Patch("rooms/:id")
  renameGroup(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body() dto: RenameGroupRoomDto,
  ) {
    return this.rooms.renameGroup(user.userId, id, dto);
  }

  @Get("rooms/:id")
  get(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.rooms.get(user.userId, id);
  }

  @Get("rooms/:id/mention/search")
  listMentionCandidates(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Query() query: ListMentionCandidatesDto,
  ) {
    return this.rooms.listMentionCandidates(user.userId, id, query);
  }

  @Post("rooms/:id/participants")
  addParticipant(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body() dto: AddRoomParticipantDto,
  ) {
    return this.rooms.addParticipant(user.userId, id, dto);
  }

  @Delete("rooms/:id/participants/:userId")
  @HttpCode(204)
  async removeParticipant(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Param("userId") targetUserId: string,
  ): Promise<void> {
    await this.rooms.removeParticipant(user.userId, id, targetUserId);
  }

  @Patch("rooms/:id/read")
  markRead(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: unknown) {
    return this.rooms.markRead(user.userId, id, markRoomReadSchema.parse(body ?? {}));
  }

  @Patch("rooms/:id/hidden")
  markHidden(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: HideRoomDto) {
    return this.rooms.markHidden(user.userId, id, dto);
  }

  @Patch("rooms/:id/mute")
  mute(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: MuteRoomDto) {
    return this.rooms.mute(user.userId, id, dto);
  }
}
