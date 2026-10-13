import { updateProjectSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateProjectDto extends createZodDto(updateProjectSchema) {}
