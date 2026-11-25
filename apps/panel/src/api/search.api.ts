import {
  type GlobalSearchQuery,
  type GlobalSearchResponse,
  globalSearchResponseSchema,
} from "@abinest/contracts";

import { http } from "./http";

import { searchRequestParams } from "@/lib/search-request";

/** Grouped Spotlight search. Response is checked against the shared contracts. */
export const searchApi = {
  async search(params: GlobalSearchQuery): Promise<GlobalSearchResponse> {
    const { data } = await http.get<unknown>("/search", {
      params: searchRequestParams(params),
    });
    return globalSearchResponseSchema.parse(data);
  },
};
