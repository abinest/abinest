import { type Message, type MessageListPage } from "@abinest/contracts";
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

/** Refresh quote previews on rows that quote the updated parent. */
export function patchReplyToForParent(
  current: InfiniteData<MessageListPage, string | undefined> | undefined,
  parent: Message,
): InfiniteData<MessageListPage, string | undefined> | undefined {
  if (!current) {
    return current;
  }
  const preview = bodyPreviewFromMessage(parent.body);
  const pages = current.pages.map((page) => {
    const data = page.data.map((row) => {
      if (row.parentId !== parent.id || row.replyTo == null) {
        return row;
      }
      return {
        ...row,
        replyTo: {
          id: parent.id,
          author: parent.author,
          bodyPreview: preview,
        },
      };
    });
    return data.some((row, index) => row !== page.data[index]) ? { ...page, data } : page;
  });
  if (pages.every((page, index) => page === current.pages[index])) {
    return current;
  }
  return { ...current, pages };
}

function bodyPreviewFromMessage(value: string): string {
  const line = value.trim().split(/\r?\n/, 1)[0] ?? "";
  return line.length > 80 ? `${line.slice(0, 80)}…` : line;
}
