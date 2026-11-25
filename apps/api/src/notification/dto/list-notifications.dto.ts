import { notificationListQuerySchema } from "@abinest/contracts";
import { createZodDto } from "nestjs-zod";

export class ListNotificationsDto extends createZodDto(notificationListQuerySchema) {}
