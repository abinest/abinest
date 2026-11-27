import {
  type CommandCandidates,
  commandCandidatesSchema,
  type CreateGroupRoomBody,
  type Directory,
  type HideRoomInput,
  type MentionCandidates,
  type MuteRoomInput,
  type RenameGroupRoomInput,
  type Room,
  directorySchema,
  mentionCandidatesSchema,
  roomSchema,
} from "@abinest/contracts";

import { http } from "./http";

/** Room directory and room detail. Responses are checked against the shared contracts. */
export const roomsApi = {
  async directory(includeHidden = false): Promise<Directory> {
    const { data } = await http.get<unknown>("/directory", {
      params: includeHidden ? { includeHidden: "true" } : undefined,
    });
    return directorySchema.parse(data);
  },

  async get(id: string): Promise<Room> {
    const { data } = await http.get<unknown>(`/rooms/${encodeURIComponent(id)}`);
    return roomSchema.parse(data);
  },

  async openPrivate(userId: string): Promise<Room> {
    const { data } = await http.put<unknown>(`/rooms/private/${encodeURIComponent(userId)}`);
    return roomSchema.parse(data);
  },

  async createGroup(body: CreateGroupRoomBody): Promise<Room> {
    const { data } = await http.post<unknown>("/rooms/group", body);
    return roomSchema.parse(data);
  },

  async renameGroup(id: string, input: RenameGroupRoomInput): Promise<Room> {
    const { data } = await http.patch<unknown>(`/rooms/${encodeURIComponent(id)}`, input);
    return roomSchema.parse(data);
  },

  async addParticipant(id: string, userId: string): Promise<Room> {
    const { data } = await http.post<unknown>(`/rooms/${encodeURIComponent(id)}/participants`, {
      userId,
    });
    return roomSchema.parse(data);
  },

  async removeParticipant(id: string, userId: string): Promise<void> {
    await http.delete(
      `/rooms/${encodeURIComponent(id)}/participants/${encodeURIComponent(userId)}`,
    );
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
