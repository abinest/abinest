import { useQuery } from "@tanstack/vue-query";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";

/** The signed-in caller's project, workspace, and room directory. */
export function useDirectoryQuery() {
  return useQuery({
    queryKey: queryKeys.directory,
    queryFn: () => roomsApi.directory(),
  });
}
