import { openPrivateRoomSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class OpenPrivateRoomDto extends createZodDto(openPrivateRoomSchema) {}
