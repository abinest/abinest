import { peopleSearchQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class PeopleSearchDto extends createZodDto(peopleSearchQuerySchema) {}
