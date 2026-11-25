import {
  type CommandCandidates,
  commandCandidatesSchema,
  type Directory,
  type HideRoomInput,
  type MentionCandidates,
  type MuteRoomInput,
  type PrivateUserSearchResponse,
  type Room,
  directorySchema,
  mentionCandidatesSchema,
  privateUserSearchResponseSchema,
  roomSchema,
} from "@abinest/contracts";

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

  async searchPrivateUsers(search: string): Promise<PrivateUserSearchResponse> {
    const { data } = await http.get<unknown>("/rooms/private", {
      params: { search },
    });
    return privateUserSearchResponseSchema.parse(data);
  },

  async openPrivate(userId: string): Promise<Room> {
    const { data } = await http.put<unknown>(`/rooms/private/${encodeURIComponent(userId)}`);
    return roomSchema.parse(data);
  },

  async markHidden(id: string, input: HideRoomInput): Promise<Room> {
    const { data } = await http.patch<unknown>(`/rooms/${encodeURIComponent(id)}/hidden`, input);
    return roomSchema.parse(data);
  },

  async mute(id: string, input: MuteRoomInput): Promise<Room> {
    const { data } = await http.patch<unknown>(`/rooms/${encodeURIComponent(id)}/mute`, input);
    return roomSchema.parse(data);
  },

  async mentionSearch(id: string, q?: string): Promise<MentionCandidates> {
    const { data } = await http.get<unknown>(`/rooms/${encodeURIComponent(id)}/mention/search`, {
      params: q && q.trim().length > 0 ? { q: q.trim() } : undefined,
    });
    return mentionCandidatesSchema.parse(data);
  },

  async commandSearch(id: string, q?: string): Promise<CommandCandidates> {
    const { data } = await http.get<unknown>(`/rooms/${encodeURIComponent(id)}/command/search`, {
      params: q && q.trim().length > 0 ? { q: q.trim() } : undefined,
    });
    return commandCandidatesSchema.parse(data);
  },

  async markRead(id: string, throughSequence?: number): Promise<Room> {
    const { data } = await http.patch<unknown>(
      `/rooms/${encodeURIComponent(id)}/read`,
      throughSequence === undefined ? {} : { throughSequence },
    );
    return roomSchema.parse(data);
  },
};
