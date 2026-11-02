import { type AuthUser } from "@app/contracts";
import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { CreateMessageDto } from "./dto/create-message.dto";
import { ListMessagesDto } from "./dto/list-messages.dto";
import { MessagesService } from "./messages.service";

@Controller()
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get("rooms/:id/messages")
  list(@CurrentUser() user: AuthUser, @Param("id") id: string, @Query() query: ListMessagesDto) {
    return this.messages.list(user.userId, id, query);
  }

  @Post("rooms/:id/messages")
  create(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: CreateMessageDto) {
    return this.messages.create(user.userId, id, dto);
  }

  @Get("messages/:id/replies")
  listReplies(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Query() query: ListMessagesDto,
  ) {
    return this.messages.listReplies(user.userId, id, query);
  }

  @Get("messages/:id")
  get(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.messages.get(user.userId, id);
  }
}
