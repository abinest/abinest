import { commandCandidatesQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ListCommandCandidatesDto extends createZodDto(commandCandidatesQuerySchema) {}
