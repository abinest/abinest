import { useQuery } from "@tanstack/vue-query";
import { type ComputedRef, computed } from "vue";

import { callsApi } from "@/api/calls.api";
import { queryKeys } from "@/api/query-keys";

export function useCallsConfig(): { callsEnabled: ComputedRef<boolean> } {
  const config = useQuery({
    queryKey: queryKeys.calls.config,
    queryFn: () => callsApi.config(),
    // Server configuration: it changes only when the API restarts.
    staleTime: Number.POSITIVE_INFINITY,
  });
  return { callsEnabled: computed(() => config.data.value?.enabled === true) };
}
