import { weekQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class WeekQueryDto extends createZodDto(weekQuerySchema) {}
