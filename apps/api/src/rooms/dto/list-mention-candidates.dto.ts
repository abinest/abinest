import { mentionCandidatesQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ListMentionCandidatesDto extends createZodDto(mentionCandidatesQuerySchema) {}
