import { updatePreferencesSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdatePreferencesDto extends createZodDto(updatePreferencesSchema) {}
