import { createMessageSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateMessageDto extends createZodDto(createMessageSchema) {}
