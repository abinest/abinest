import { notificationListQuerySchema } from "@app/contracts";
import { createZodDto } from "nestjs-zod";

export class ListNotificationsDto extends createZodDto(notificationListQuerySchema) {}
