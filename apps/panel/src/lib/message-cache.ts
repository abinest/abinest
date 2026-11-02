import { type Message, type MessageListPage } from "@app/contracts";
import { type InfiniteData } from "@tanstack/vue-query";

/** Inserts a confirmed message at the front of the newest page, once. */
export function prependConfirmedMessage(
  current: InfiniteData<MessageListPage, string | undefined> | undefined,
  message: Message,
): InfiniteData<MessageListPage, string | undefined> {
  if (current?.pages.some((page) => page.data.some((row) => row.id === message.id))) {
    return current;
  }

  if (!current || current.pages.length === 0) {
    return {
      pages: [{ data: [message], nextCursor: null, hasMore: false }],
      pageParams: [undefined],
    };
  }

  const [first, ...rest] = current.pages;
  if (!first) {
    return {
      pages: [{ data: [message], nextCursor: null, hasMore: false }],
      pageParams: [undefined],
    };
  }

  return {
    ...current,
    pages: [{ ...first, data: [message, ...first.data] }, ...rest],
  };
}

/** Replaces a message already present in an infinite list by id; no-op if missing. */
export function replaceConfirmedMessage(
  current: InfiniteData<MessageListPage, string | undefined> | undefined,
  message: Message,
): InfiniteData<MessageListPage, string | undefined> | undefined {
  if (!current) {
    return current;
  }
  const hasMessage = current.pages.some((page) => page.data.some((row) => row.id === message.id));
  if (!hasMessage) {
    return current;
  }
  return {
    ...current,
    pages: current.pages.map((page) => ({
      ...page,
      data: page.data.map((row) => (row.id === message.id ? message : row)),
    })),
  };
}
