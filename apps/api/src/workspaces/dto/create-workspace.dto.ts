import { createWorkspaceSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateWorkspaceDto extends createZodDto(createWorkspaceSchema) {}
