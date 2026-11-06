import { updatePreferencesSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdatePreferencesDto extends createZodDto(updatePreferencesSchema) {}
