import { confirmPasswordResetSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ConfirmPasswordResetDto extends createZodDto(confirmPasswordResetSchema) {}
