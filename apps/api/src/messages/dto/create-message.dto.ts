import { createMessageSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateMessageDto extends createZodDto(createMessageSchema) {}
