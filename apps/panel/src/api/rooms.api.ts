import { type Directory, type Room, directorySchema, roomSchema } from "@app/contracts";

import { http } from "./http";

/** Room directory and room detail. Responses are checked against the shared contracts. */
export const roomsApi = {
  async directory(): Promise<Directory> {
    const { data } = await http.get<unknown>("/directory");
    return directorySchema.parse(data);
  },

  async get(id: string): Promise<Room> {
    const { data } = await http.get<unknown>(`/rooms/${encodeURIComponent(id)}`);
    return roomSchema.parse(data);
  },

  async markRead(id: string, throughSequence?: number): Promise<Room> {
    const { data } = await http.patch<unknown>(
      `/rooms/${encodeURIComponent(id)}/read`,
      throughSequence === undefined ? {} : { throughSequence },
    );
    return roomSchema.parse(data);
  },
};
