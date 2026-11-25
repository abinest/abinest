import { type AuthUser } from "@abinest/contracts";
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from "@nestjs/common";
import { type Response } from "express";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { CreateMessageDto } from "./dto/create-message.dto";
import { ListMessagesDto } from "./dto/list-messages.dto";
import { UpdateMessageDto } from "./dto/update-message.dto";
import { MessageFilesService } from "./message-files.service";
import { MessagesService } from "./messages.service";

@Controller()
export class MessagesController {
  constructor(
    private readonly messages: MessagesService,
    private readonly messageFiles: MessageFilesService,
  ) {}

  @Get("rooms/:id/messages")
  list(@CurrentUser() user: AuthUser, @Param("id") id: string, @Query() query: ListMessagesDto) {
    return this.messages.list(user.userId, id, query);
  }

  @Post("rooms/:id/messages")
  create(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: CreateMessageDto) {
    return this.messages.create({ userId: user.userId, role: user.role }, id, dto);
  }

  @Get("messages/:id/replies")
  listReplies(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Query() query: ListMessagesDto,
  ) {
    return this.messages.listReplies(user.userId, id, query);
  }

  @Get("messages/:messageId/files/:fileId/content")
  async fileContent(
    @CurrentUser() user: AuthUser,
    @Param("messageId") messageId: string,
    @Param("fileId") fileId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const result = await this.messageFiles.openContent(user.userId, messageId, fileId);
    response.setHeader("Content-Type", result.contentType);
    response.setHeader("Content-Length", String(result.byteSize));
    response.setHeader("Cache-Control", result.cacheControl);
    response.setHeader("Content-Disposition", result.contentDisposition);
    return new StreamableFile(result.body);
  }

  @Get("messages/:id")
  get(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.messages.get(user.userId, id);
  }

  @Patch("messages/:id")
  update(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() dto: UpdateMessageDto) {
    return this.messages.update(user.userId, id, dto);
  }
}
