import { entrySearchQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class EntrySearchQueryDto extends createZodDto(entrySearchQuerySchema) {}
