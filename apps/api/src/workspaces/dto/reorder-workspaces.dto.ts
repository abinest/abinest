import { reorderWorkspacesSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ReorderWorkspacesDto extends createZodDto(reorderWorkspacesSchema) {}
