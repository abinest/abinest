import { updateMembershipRoleSchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateMembershipRoleDto extends createZodDto(updateMembershipRoleSchema) {}
