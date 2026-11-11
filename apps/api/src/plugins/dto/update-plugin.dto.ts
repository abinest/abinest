import { updatePluginInstallSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdatePluginDto extends createZodDto(updatePluginInstallSchema) {}
