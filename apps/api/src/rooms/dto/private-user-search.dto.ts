import { privateUserSearchQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class PrivateUserSearchDto extends createZodDto(privateUserSearchQuerySchema) {}
