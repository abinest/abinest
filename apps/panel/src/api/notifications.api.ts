import {
  type Notification,
  type NotificationListPage,
  notificationListPageSchema,
  notificationSchema,
} from "@abinest/contracts";

import { http } from "./http";

export interface ListNotificationsParams {
  limit?: number;
  cursor?: string;
  unread?: boolean;
  type?: string;
  excludeType?: string;
}

/** In-app notification endpoints. Responses are checked against the shared contracts. */
export const notificationsApi = {
  async list(params: ListNotificationsParams): Promise<NotificationListPage> {
    const query: Record<string, string | number> = {};
    if (params.limit !== undefined) {
      query.limit = params.limit;
    }
    if (params.cursor) {
      query.cursor = params.cursor;
    }
    if (params.unread !== undefined) {
      query["filter[unread]"] = params.unread ? "true" : "false";
    }
    if (params.type !== undefined) {
      query["filter[type]"] = params.type;
    }
    if (params.excludeType !== undefined) {
      query["filter[excludeType]"] = params.excludeType;
    }

    const { data } = await http.get<unknown>("/notifications", { params: query });
    return notificationListPageSchema.parse(data);
  },

  async markRead(id: string): Promise<Notification> {
    const { data } = await http.patch<unknown>(`/notifications/${encodeURIComponent(id)}/read`);
    return notificationSchema.parse(data);
  },
};
