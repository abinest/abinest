import {
  type CreateAnnouncementReplyInput as CreateThreadReplyInput,
  type CreateAnnouncementRootInput as CreateThreadInput,
  type CreateChatMessageInput,
  type Message,
  type MessageListPage,
  messageListPageSchema,
  messageSchema,
} from "@app/contracts";
import { AxiosError, AxiosHeaders } from "axios";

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

  /** Walks thread roots until `messageId` is found. There is no single-message read. */
  async findThreadRoot(roomId: string, messageId: string): Promise<Message> {
    let cursor: string | undefined;
    for (;;) {
      const page = await this.list(roomId, { limit: 100, cursor, sort: "lastActivityAt:desc" });
      const found = page.data.find((item) => item.id === messageId);
      if (found) {
        return found;
      }
      if (!page.hasMore || !page.nextCursor || page.nextCursor === cursor) {
        throw messageNotFound();
      }
      cursor = page.nextCursor;
    }
  },
};

function messageNotFound(): AxiosError {
  return new AxiosError("Message not found", AxiosError.ERR_BAD_REQUEST, undefined, undefined, {
    data: {
      type: "about:blank",
      title: "Not Found",
      status: 404,
      detail: "Message not found.",
      code: "MESSAGE_NOT_FOUND",
      traceId: "client",
    },
    status: 404,
    statusText: "Not Found",
    headers: {},
    config: { headers: new AxiosHeaders() },
  });
}
