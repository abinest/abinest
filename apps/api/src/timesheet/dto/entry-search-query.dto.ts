import { entrySearchQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class EntrySearchQueryDto extends createZodDto(entrySearchQuerySchema) {}
