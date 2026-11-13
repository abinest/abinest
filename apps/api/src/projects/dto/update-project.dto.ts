import { updateProjectSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateProjectDto extends createZodDto(updateProjectSchema) {}
