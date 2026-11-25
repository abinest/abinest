import { updatePluginInstallSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdatePluginDto extends createZodDto(updatePluginInstallSchema) {}
