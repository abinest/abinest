import { type Directory } from "@abinest/contracts";
import { type QueryClient } from "@tanstack/vue-query";

import { queryKeys } from "@/api/query-keys";

export function patchDirectories(
  queryClient: QueryClient,
  patch: (directory: Directory) => Directory,
): void {
  queryClient.setQueriesData<Directory>({ queryKey: queryKeys.directory }, (current) =>
    current ? patch(current) : current,
  );
}
