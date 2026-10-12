import { adminUserListQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ListUsersDto extends createZodDto(adminUserListQuerySchema) {}
