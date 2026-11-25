import { updateMembershipRoleSchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class UpdateMembershipRoleDto extends createZodDto(updateMembershipRoleSchema) {}
