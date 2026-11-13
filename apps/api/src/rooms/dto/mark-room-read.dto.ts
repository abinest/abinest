import { markRoomReadSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class MarkRoomReadDto extends createZodDto(markRoomReadSchema) {}
