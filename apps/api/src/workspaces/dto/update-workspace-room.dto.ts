import { updateWorkspaceRoomSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateWorkspaceRoomDto extends createZodDto(updateWorkspaceRoomSchema) {}
