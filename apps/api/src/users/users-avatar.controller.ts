import { Controller, Get, Param, Query, Res, StreamableFile } from "@nestjs/common";
import { type Response } from "express";

import { AuthService } from "../auth/auth.service";
import { AvatarSizeQueryDto } from "../auth/dto/avatar-size-query.dto";

/**
 * Cookie-authenticated avatar bytes for any user id.
 * Not admin-gated — keep off UsersController (@Roles ADMIN).
 * Available only when STORAGE_ENABLED wires AuthService storage.
 */
@Controller("users")
export class UsersAvatarController {
  constructor(private readonly auth: AuthService) {}

  @Get(":userId/avatar")
  async content(
    @Param("userId") userId: string,
    @Query() query: AvatarSizeQueryDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.getUserAvatar(userId, query.size);
    response.setHeader("Content-Type", result.contentType);
    response.setHeader("Content-Length", String(result.byteSize));
    response.setHeader("Cache-Control", result.cacheControl);
    response.setHeader("ETag", result.etag);
    return new StreamableFile(result.body);
  }
}
