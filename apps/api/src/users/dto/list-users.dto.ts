import { adminUserListQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ListUsersDto extends createZodDto(adminUserListQuerySchema) {}
