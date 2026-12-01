import { type AuthUser } from "@abinest/contracts";
import { Controller, Delete, Get, HttpCode, Param, Post, UploadedFile } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { ServeFile } from "../common/serve-file.decorator";
import { FileUpload } from "../upload/file-upload.decorator";

import { FilesService } from "./files.service";

@Controller("files")
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @FileUpload()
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
  @ServeFile()
  content(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.files.getContent(user.userId, id);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<void> {
    await this.files.delete(user.userId, id);
  }
}
