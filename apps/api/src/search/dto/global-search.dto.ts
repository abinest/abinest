import { globalSearchQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class GlobalSearchDto extends createZodDto(globalSearchQuerySchema) {}
