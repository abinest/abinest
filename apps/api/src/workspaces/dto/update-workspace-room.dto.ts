import { updateWorkspaceRoomSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateWorkspaceRoomDto extends createZodDto(updateWorkspaceRoomSchema) {}
