import { createGroupRoomSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateGroupRoomDto extends createZodDto(createGroupRoomSchema) {}
