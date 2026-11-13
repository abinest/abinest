import {
  type CreateAnnouncementReplyInput as CreateThreadReplyInput,
  type CreateAnnouncementRootInput as CreateThreadInput,
  type CreateChatMessageInput,
  type Message,
  type MessageListPage,
  messageListPageSchema,
  messageSchema,
  type UpdateMessageInput,
} from "@abinest/contracts";

import { http } from "./http";

export interface ListMessagesParams {
  limit?: number;
  cursor?: string;
  sort?: string;
}

function listParams(params: ListMessagesParams): Record<string, string | number> {
  const query: Record<string, string | number> = {};
  if (params.limit !== undefined) {
    query.limit = params.limit;
  }
  if (params.cursor) {
    query.cursor = params.cursor;
  }
  if (params.sort) {
    query.sort = params.sort;
  }
  return query;
}

/** Room message endpoints. Responses are checked against the shared contracts. */
export const messagesApi = {
  async list(roomId: string, params: ListMessagesParams = {}): Promise<MessageListPage> {
    const { data } = await http.get<unknown>(`/rooms/${encodeURIComponent(roomId)}/messages`, {
      params: listParams(params),
    });
    return messageListPageSchema.parse(data);
  },

  async createChat(roomId: string, input: CreateChatMessageInput): Promise<Message> {
    const { data } = await http.post<unknown>(
      `/rooms/${encodeURIComponent(roomId)}/messages`,
      input,
    );
    return messageSchema.parse(data);
  },

  async createThread(roomId: string, input: CreateThreadInput): Promise<Message> {
    const { data } = await http.post<unknown>(
      `/rooms/${encodeURIComponent(roomId)}/messages`,
      input,
    );
    return messageSchema.parse(data);
  },

  async createReply(roomId: string, input: CreateThreadReplyInput): Promise<Message> {
    const { data } = await http.post<unknown>(
      `/rooms/${encodeURIComponent(roomId)}/messages`,
      input,
    );
    return messageSchema.parse(data);
  },

  async listReplies(messageId: string, params: ListMessagesParams = {}): Promise<MessageListPage> {
    const { data } = await http.get<unknown>(`/messages/${encodeURIComponent(messageId)}/replies`, {
      params: listParams(params),
    });
    return messageListPageSchema.parse(data);
  },

  async get(messageId: string): Promise<Message> {
    const { data } = await http.get<unknown>(`/messages/${encodeURIComponent(messageId)}`);
    return messageSchema.parse(data);
  },

  async update(messageId: string, input: UpdateMessageInput): Promise<Message> {
    const { data } = await http.patch<unknown>(`/messages/${encodeURIComponent(messageId)}`, input);
    return messageSchema.parse(data);
  },
};
