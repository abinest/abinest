import { reorderWorkspaceRoomsSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ReorderWorkspaceRoomsDto extends createZodDto(reorderWorkspaceRoomsSchema) {}
