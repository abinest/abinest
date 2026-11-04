import { openPrivateRoomParamsSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class OpenPrivateRoomParamsDto extends createZodDto(openPrivateRoomParamsSchema) {}
