import { installPluginSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class InstallPluginDto extends createZodDto(installPluginSchema) {}
