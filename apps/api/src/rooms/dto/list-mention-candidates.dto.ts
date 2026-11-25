import { mentionCandidatesQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ListMentionCandidatesDto extends createZodDto(mentionCandidatesQuerySchema) {}
