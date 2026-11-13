import { messageListQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ListMessagesDto extends createZodDto(messageListQuerySchema) {}
