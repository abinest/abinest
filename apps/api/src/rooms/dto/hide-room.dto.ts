import { hideRoomSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class HideRoomDto extends createZodDto(hideRoomSchema) {}
