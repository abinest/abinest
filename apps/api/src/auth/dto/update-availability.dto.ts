import { updateAvailabilitySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateAvailabilityDto extends createZodDto(updateAvailabilitySchema) {}
