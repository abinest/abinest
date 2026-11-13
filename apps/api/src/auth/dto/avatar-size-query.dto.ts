import { avatarSizeQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class AvatarSizeQueryDto extends createZodDto(avatarSizeQuerySchema) {}
