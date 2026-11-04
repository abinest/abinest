import {
  type GlobalSearchQuery,
  type GlobalSearchResponse,
  globalSearchResponseSchema,
} from "@app/contracts";

import { http } from "./http";

/** Grouped Spotlight search. Response is checked against the shared contracts. */
export const searchApi = {
  async search(params: GlobalSearchQuery): Promise<GlobalSearchResponse> {
    // Send limits as strings so `0` is never dropped by query serialization.
    const { data } = await http.get<unknown>("/search", {
      params: {
        q: params.q,
        peopleLimit: String(params.peopleLimit),
        roomsLimit: String(params.roomsLimit),
        messagesLimit: String(params.messagesLimit),
        ...(params.peopleCursor ? { peopleCursor: params.peopleCursor } : {}),
        ...(params.roomsCursor ? { roomsCursor: params.roomsCursor } : {}),
        ...(params.messagesCursor ? { messagesCursor: params.messagesCursor } : {}),
      },
    });
    return globalSearchResponseSchema.parse(data);
  },
};
