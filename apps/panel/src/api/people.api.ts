import { type PeopleSearchResponse, peopleSearchResponseSchema } from "@abinest/contracts";

import { http } from "./http";

export const peopleApi = {
  async search(search: string): Promise<PeopleSearchResponse> {
    const { data } = await http.get<unknown>("/people", { params: { search } });
    return peopleSearchResponseSchema.parse(data);
  },
};
