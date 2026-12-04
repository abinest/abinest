import { type NotificationListPage } from "@abinest/contracts";
import { AxiosError } from "axios";

import { type ListNotificationsParams, notificationsApi } from "@/api/notifications.api";

export const NOTIFICATION_PAGE_SIZE = 10;

const EMPTY_PAGE: NotificationListPage = { data: [], nextCursor: null, hasMore: false };

// A missing list route still answers 404; it reads as an empty list, not a failure.
export async function listNotificationPage(
  params: Omit<ListNotificationsParams, "limit">,
): Promise<NotificationListPage> {
  try {
    return await notificationsApi.list({ ...params, limit: NOTIFICATION_PAGE_SIZE });
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 404) {
      return EMPTY_PAGE;
    }
    throw error;
  }
}

export function unreadPageBadge(first: NotificationListPage | undefined): string | null {
  if (!first || first.data.length === 0) {
    return null;
  }
  return first.hasMore ? `${NOTIFICATION_PAGE_SIZE}+` : String(first.data.length);
}
