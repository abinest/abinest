import { updateAvailabilitySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateAvailabilityDto extends createZodDto(updateAvailabilitySchema) {}
