import { createWorkspaceSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateWorkspaceDto extends createZodDto(createWorkspaceSchema) {}
