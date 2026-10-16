import { createGroupRoomSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateGroupRoomDto extends createZodDto(createGroupRoomSchema) {}
