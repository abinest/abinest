import { updateAdminUserSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateUserDto extends createZodDto(updateAdminUserSchema) {}
