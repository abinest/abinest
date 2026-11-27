import { renameGroupRoomSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class RenameGroupRoomDto extends createZodDto(renameGroupRoomSchema) {}
