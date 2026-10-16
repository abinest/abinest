import { addRoomParticipantSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class AddRoomParticipantDto extends createZodDto(addRoomParticipantSchema) {}
