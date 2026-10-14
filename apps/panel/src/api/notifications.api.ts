import {
  type Notification,
  type NotificationListPage,
  notificationListPageSchema,
  notificationSchema,
} from "@app/contracts";

import { http } from "./http";

export interface ListNotificationsParams {
  limit?: number;
  cursor?: string;
  unread: boolean;
}

/** In-app notification endpoints. Responses are checked against the shared contracts. */
export const notificationsApi = {
  async list(params: ListNotificationsParams): Promise<NotificationListPage> {
    const query: Record<string, string | number> = {
      "filter[unread]": params.unread ? "true" : "false",
    };
    if (params.limit !== undefined) {
      query.limit = params.limit;
    }
    if (params.cursor) {
      query.cursor = params.cursor;
    }

    const { data } = await http.get<unknown>("/notifications", { params: query });
    return notificationListPageSchema.parse(data);
  },

  async markRead(id: string): Promise<Notification> {
    const { data } = await http.patch<unknown>(`/notifications/${encodeURIComponent(id)}/read`);
    return notificationSchema.parse(data);
  },
};
