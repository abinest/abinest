import { createWorkspaceRoomSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateWorkspaceRoomDto extends createZodDto(createWorkspaceRoomSchema) {}
