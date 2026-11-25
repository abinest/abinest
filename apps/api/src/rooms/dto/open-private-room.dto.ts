import { openPrivateRoomParamsSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class OpenPrivateRoomParamsDto extends createZodDto(openPrivateRoomParamsSchema) {}
