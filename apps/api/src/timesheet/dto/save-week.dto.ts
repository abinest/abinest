import { saveWeekSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class SaveWeekDto extends createZodDto(saveWeekSchema) {}
