import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export class StartCallDto extends createZodDto(z.object({}).strict()) {}
