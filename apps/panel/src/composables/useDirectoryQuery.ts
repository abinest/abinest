import { keepPreviousData, useQuery } from "@tanstack/vue-query";
import { computed, type MaybeRefOrGetter, toValue } from "vue";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";

/** The signed-in caller's project, workspace, and room directory. */
export function useDirectoryQuery(
  includeHidden: MaybeRefOrGetter<boolean> = false,
  options: { staleTime?: number } = {},
) {
  return useQuery({
    queryKey: computed(() =>
      toValue(includeHidden) ? queryKeys.directoryWithHidden : queryKeys.directory,
    ),
    queryFn: ({ queryKey }) => roomsApi.directory(queryKey.length > 1),
    placeholderData: keepPreviousData,
    ...options,
  });
}
