import { createJoinTokenSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateJoinTokenDto extends createZodDto(createJoinTokenSchema) {}
