import { muteRoomSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class MuteRoomDto extends createZodDto(muteRoomSchema) {}
