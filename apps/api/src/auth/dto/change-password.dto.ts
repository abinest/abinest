import { changePasswordSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
