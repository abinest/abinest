import { reorderWorkspacesSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ReorderWorkspacesDto extends createZodDto(reorderWorkspacesSchema) {}
