import { updateProfileSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateProfileDto extends createZodDto(updateProfileSchema) {}
