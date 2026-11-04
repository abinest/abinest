import { globalSearchQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class GlobalSearchDto extends createZodDto(globalSearchQuerySchema) {}
