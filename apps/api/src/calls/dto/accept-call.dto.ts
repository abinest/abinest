import { acceptCallSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class AcceptCallDto extends createZodDto(acceptCallSchema) {}
