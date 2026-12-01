import { Controller, Get, Param, Query } from "@nestjs/common";

import { AuthService } from "../auth/auth.service";
import { AvatarSizeQueryDto } from "../auth/dto/avatar-size-query.dto";
import { ServeFile } from "../common/serve-file.decorator";

/**
 * Cookie-authenticated avatar bytes for any user id.
 * Not admin-gated — keep off UsersController (@Roles ADMIN).
 */
@Controller("users")
export class UsersAvatarController {
  constructor(private readonly auth: AuthService) {}

  @Get(":userId/avatar")
  @ServeFile()
  content(@Param("userId") userId: string, @Query() query: AvatarSizeQueryDto) {
    return this.auth.getUserAvatar(userId, query.size);
  }
}
