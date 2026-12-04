import { joinCallSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class JoinCallDto extends createZodDto(joinCallSchema) {}
