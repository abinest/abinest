import { messageListQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ListMessagesDto extends createZodDto(messageListQuerySchema) {}
