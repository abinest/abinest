import { addRoomParticipantSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class AddRoomParticipantDto extends createZodDto(addRoomParticipantSchema) {}
