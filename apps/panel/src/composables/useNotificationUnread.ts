import { MESSAGE_MENTIONED_NOTIFICATION_TYPE } from "@abinest/contracts";
import { useInfiniteQuery } from "@tanstack/vue-query";
import { computed } from "vue";

import { queryKeys } from "@/api/query-keys";
import { listNotificationPage, unreadPageBadge } from "@/lib/notification-list";

export function useNotificationUnread() {
  const query = useInfiniteQuery({
    queryKey: queryKeys.notifications.bell.unread,
    queryFn: ({ pageParam }) =>
      listNotificationPage({
        cursor: pageParam,
        unread: true,
        excludeType: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    refetchInterval: 60_000,
  });

  const badge = computed(() => unreadPageBadge(query.data.value?.pages[0]));

  return { query, badge };
}
