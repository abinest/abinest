import { changePasswordSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
