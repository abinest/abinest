import { uninstallPluginQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UninstallPluginQueryDto extends createZodDto(uninstallPluginQuerySchema) {}
