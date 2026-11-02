import { updateMessageSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateMessageDto extends createZodDto(updateMessageSchema) {}
