import { hideRoomSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class HideRoomDto extends createZodDto(hideRoomSchema) {}
