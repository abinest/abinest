import { type AuthUser } from "@abinest/contracts";
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
} from "@nestjs/common";
import { type Response } from "express";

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
  async content(
    @CurrentUser() user: AuthUser,
    @Query() query: AvatarSizeQueryDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.getAvatar(user.userId, query.size);
    response.setHeader("Content-Type", result.contentType);
    response.setHeader("Content-Length", String(result.byteSize));
    response.setHeader("Cache-Control", result.cacheControl);
    response.setHeader("ETag", result.etag);
    return new StreamableFile(result.body);
  }

  @Delete()
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser): Promise<void> {
    await this.auth.deleteAvatar(user.userId);
  }
}
