import { updateProfileSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateProfileDto extends createZodDto(updateProfileSchema) {}
