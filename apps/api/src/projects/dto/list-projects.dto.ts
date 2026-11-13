import { projectListQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ListProjectsDto extends createZodDto(projectListQuerySchema) {}
