import { projectListQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ListProjectsDto extends createZodDto(projectListQuerySchema) {}
