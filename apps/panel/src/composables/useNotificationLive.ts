import { useQueryClient } from "@tanstack/vue-query";
import { onUnmounted } from "vue";

import { queryKeys } from "@/api/query-keys";
import { onRealtimeConnect, onRealtimeEvent } from "@/composables/useRealtimeSocket";

export function useNotificationLive(): void {
  const queryClient = useQueryClient();

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
  }

  const unsubscribers = [
    onRealtimeEvent((event) => {
      if (event.type === "notification.created" || event.type === "notification.read") {
        refresh();
      }
    }),
    onRealtimeConnect(refresh),
  ];

  onUnmounted(() => {
    for (const unsubscribe of unsubscribers) {
      unsubscribe();
    }
  });
}
