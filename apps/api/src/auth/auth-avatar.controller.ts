import { type AuthUser } from "@abinest/contracts";
import { Controller, Delete, Get, HttpCode, Post, Query, UploadedFile } from "@nestjs/common";

import { ServeFile } from "../common/serve-file.decorator";
import { FileUpload } from "../upload/file-upload.decorator";

import { AuthService } from "./auth.service";
import { CurrentUser } from "./decorators/current-user.decorator";
import { AvatarSizeQueryDto } from "./dto/avatar-size-query.dto";

@Controller("auth/me/avatar")
export class AuthAvatarController {
  constructor(private readonly auth: AuthService) {}

  @Post()
  @FileUpload("image")
  upload(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.auth.uploadAvatar(
      user.userId,
      file
        ? {
            buffer: file.buffer,
            originalname: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
          }
        : undefined,
    );
  }

  @Get()
  @ServeFile()
  content(@CurrentUser() user: AuthUser, @Query() query: AvatarSizeQueryDto) {
    return this.auth.getAvatar(user.userId, query.size);
  }

  @Delete()
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.deleteAvatar(user.userId);
  }
}
