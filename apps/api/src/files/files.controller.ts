import { type AuthUser, FILE_MAX_BYTE_SIZE } from "@abinest/contracts";
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { type Response } from "express";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { FilesService } from "./files.service";

@Controller("files")
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: FILE_MAX_BYTE_SIZE },
    }),
  )
  upload(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.files.upload(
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

  @Get(":id")
  get(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.files.getMetadata(user.userId, id);
  }

  @Get(":id/content")
  async content(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.files.getContent(user.userId, id);
    response.setHeader("Content-Type", result.contentType);
    response.setHeader("Content-Length", String(result.byteSize));
    response.setHeader("Cache-Control", result.cacheControl);
    response.setHeader("Content-Disposition", result.contentDisposition);
    return new StreamableFile(result.body);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<void> {
    await this.files.delete(user.userId, id);
  }
}
