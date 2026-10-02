import { refreshSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class RefreshDto extends createZodDto(refreshSchema) {}
