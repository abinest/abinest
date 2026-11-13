import { privateUserSearchQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class PrivateUserSearchDto extends createZodDto(privateUserSearchQuerySchema) {}
