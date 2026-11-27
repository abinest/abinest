import { directoryQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class DirectoryQueryDto extends createZodDto(directoryQuerySchema) {}
