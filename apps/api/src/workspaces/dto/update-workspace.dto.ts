import { updateWorkspaceSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateWorkspaceDto extends createZodDto(updateWorkspaceSchema) {}
