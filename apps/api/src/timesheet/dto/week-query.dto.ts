import { weekQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class WeekQueryDto extends createZodDto(weekQuerySchema) {}
