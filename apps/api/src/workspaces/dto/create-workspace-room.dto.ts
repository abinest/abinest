import { createWorkspaceRoomSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateWorkspaceRoomDto extends createZodDto(createWorkspaceRoomSchema) {}
