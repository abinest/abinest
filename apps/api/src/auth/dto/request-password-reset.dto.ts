import { requestPasswordResetSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class RequestPasswordResetDto extends createZodDto(requestPasswordResetSchema) {}
