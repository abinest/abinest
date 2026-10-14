import { createJoinTokenSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateJoinTokenDto extends createZodDto(createJoinTokenSchema) {}
