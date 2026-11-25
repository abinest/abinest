import { updateWorkspaceSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateWorkspaceDto extends createZodDto(updateWorkspaceSchema) {}
