import { muteRoomSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class MuteRoomDto extends createZodDto(muteRoomSchema) {}
