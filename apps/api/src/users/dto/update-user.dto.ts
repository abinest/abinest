import { updateAdminUserSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateUserDto extends createZodDto(updateAdminUserSchema) {}
