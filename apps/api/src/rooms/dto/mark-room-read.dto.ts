import { markRoomReadSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class MarkRoomReadDto extends createZodDto(markRoomReadSchema) {}
