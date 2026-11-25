import { createProjectSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class CreateProjectDto extends createZodDto(createProjectSchema) {}
