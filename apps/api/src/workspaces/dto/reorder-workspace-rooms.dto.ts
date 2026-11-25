import { reorderWorkspaceRoomsSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ReorderWorkspaceRoomsDto extends createZodDto(reorderWorkspaceRoomsSchema) {}
