import { confirmEmailVerificationSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ConfirmEmailVerificationDto extends createZodDto(confirmEmailVerificationSchema) {}
