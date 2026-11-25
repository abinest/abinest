import { saveWeekSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class SaveWeekDto extends createZodDto(saveWeekSchema) {}
