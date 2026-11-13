import { updateMessageSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateMessageDto extends createZodDto(updateMessageSchema) {}
