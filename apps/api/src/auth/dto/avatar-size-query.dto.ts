import { avatarSizeQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class AvatarSizeQueryDto extends createZodDto(avatarSizeQuerySchema) {}
